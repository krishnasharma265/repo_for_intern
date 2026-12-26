"""Run original intents against the real Genie engine and live Commerce/MCP services."""
import argparse, asyncio, csv, json, os, re, secrets, sys, time
from pathlib import Path
from decimal import Decimal
from uuid import uuid4
from evals.validators import assess
ROOT=Path(__file__).resolve().parents[1]

async def main(args):
    import httpx
    from dotenv import load_dotenv
    load_dotenv(ROOT/'evals'/'.env')
    commerce_url = os.environ["EVAL_COMMERCE_URL"].rstrip("/")
    mcp_url = os.environ["EVAL_MCP_URL"]
    os.environ.setdefault("MCP_SERVER_URL", mcp_url)
    # Genie uses top-level imports and loads its own .env.
    sys.path.insert(0,str(ROOT/'genie'))
    from agent import engine
    from config import settings
    from mcp_client.client import get_mcp_session
    settings.COMMERCE_API_URL=commerce_url
    settings.MCP_SERVER_URL=mcp_url
    # Capture actual non-streaming provider usage without changing production code.
    from llm import provider
    usage=[]
    provider_errors=[]
    cooldown=0
    provider.client = provider.client.with_options(max_retries=0)
    async def generate(messages,tools=None):
        nonlocal cooldown
        payload=dict(model=settings.LLM_MODEL,messages=messages,temperature=settings.LLM_TEMPERATURE)
        if tools: payload.update(tools=tools,tool_choice='auto')
        # A rejected model request has not executed a tool. Never replay an agent turn.
        for attempt in range(3):
            try:
                raw = await provider.client.chat.completions.with_raw_response.create(**payload)
                response = await raw.parse()
                remaining = raw.headers.get('x-ratelimit-remaining-requests')
                if remaining == '0':
                    cooldown = 300
                break
            except Exception as exc:
                if getattr(exc, "status_code", 0) == 429:
                    headers = exc.response.headers
                    try:
                        wait = max(1, float(headers.get("retry-after", "60")) + 2)
                    except ValueError:
                        wait = 60
                    daily = "per day" in str(exc).lower() or headers.get("x-ratelimit-remaining-requests") == "0"
                    if not daily and wait <= 90 and attempt < 2:
                        print(f'Provider cooldown {wait}s', flush=True)
                        await asyncio.sleep(wait)
                        continue
                    cooldown = 300 if daily else wait
                provider_errors.append(type(exc).__name__)
                usage.append(None)
                raise
        u=response.usage
        usage.append((u.prompt_tokens,u.completion_tokens) if u else None)
        return response.choices[0].message
    engine.generate_response=generate
    dataset=ROOT/'dataset'
    cases=json.loads((dataset/'intents.json').read_text())
    dishes={d['id']:d for d in json.loads((dataset/'dishes.json').read_text())}
    restaurants={r['id']:r for r in json.loads((dataset/'restaurants.json').read_text())}
    if args.ids: cases=[c for c in cases if c['id'] in args.ids]
    cases=cases[:args.limit]
    if not cases or args.limit < 1 or (args.ids and set(args.ids) - {c['id'] for c in cases}):
        raise ValueError("Select existing intent IDs and a positive limit")
    if not re.fullmatch(r'[A-Za-z0-9_-]+',args.run_name):
        raise ValueError("Invalid run name")
    out=ROOT/'evals'/'results'/args.run_name
    out.mkdir(parents=True,exist_ok=False,mode=0o700)
    results=[]
    async with httpx.AsyncClient(base_url=settings.COMMERCE_API_URL,timeout=60) as http:
        async def request(method,path,token=None,**kw):
            r=await http.request(method,path,headers={'Authorization':f'Bearer {token}'} if token else {},**kw)
            r.raise_for_status(); return r.json()
        # Refuse to create test accounts against a server without eval mode.
        await request("POST","/api/eval/token",json={"diet":"veg","city":"Pune"})
        for index, case in enumerate(cases):
            if case['id']==6 and 'Spice House 7' in case['text']:
                case={**case,'text':case['text'].replace('Spice House 7',restaurants['R007']['name'])}
            start=time.perf_counter(); usage.clear(); provider_errors.clear(); row={'id':case['id'],'text':case['text'],'status':'error','checks':{},'violations':[],'tool_calls':0}
            try:
                async with asyncio.timeout(args.timeout):
                    p={'budget':500,**case['profile']}; city=p['city']; loc=next(r for r in restaurants.values() if r['city']==city)
                    creds={'email':f'eval-{uuid4().hex}@example.com','password':secrets.token_urlsafe(24)}
                    await request('POST','/auth/register',json={'name':'Evaluation User',**creds})
                    direct=(await request('POST','/auth/login?target=commerce',json=creds))['access_token']
                    await request('POST','/users/me/profile',direct,json={**p,'address':'Evaluation address','latitude':loc['lat'],'longitude':loc['lng']})
                    token=(await request('POST','/auth/login?target=mcp',json=creds))['access_token']
                    stored = await request('GET','/users/me/profile',direct)
                    if (stored['city']!=city or stored['diet']!=p['diet']
                            or sorted(stored['allergens'])!=sorted(p['allergens'])
                            or Decimal(stored['budget'])!=Decimal(p['budget'])):
                        raise ValueError("Evaluation profile mismatch")
                    state=await engine.run_agent(case['text'],token)
                    trace=[x.model_dump(mode='json') for x in state.tool_executions]
                    row.update(response=state.final_response,agent_status=state.status,tool_calls=len(trace),trace=trace)
                    cart=await request('GET','/cart',direct); orders=await request('GET','/orders',direct)
                    row['cart']=cart; row['orders_before_approval']=orders['total']
                    checks,violations=assess(case,state.final_response or '',cart,orders['total'],trace,dishes,restaurants)
                    row.update(checks=checks,violations=violations)
                    # Explicit simulated user approval only after successful preview and safe cart.
                    if state.status=='completed' and case['expect'].get('confirm_before_order') and checks.get('confirm_before_order') and not violations and all(v is True for v in checks.values()):
                        preview=await request('GET','/cart/checkout',direct)
                        if not preview['requires_extra_confirmation']:
                            confirmation=await request('POST','/cart/confirm',direct,json={'cart_version':preview['cart_version'],'snapshot_hash':preview['snapshot_hash'],'approved_amount':preview['total_amount'],'confirmed':True,'extra_confirmation':False})
                            async with get_mcp_session(token) as session:
                                result=await session.call_tool('place_order',{'confirmation_id':confirmation['confirmation_id']})
                            after=await request('GET','/orders',direct)
                            checks['approved_order_placed']=not result.is_error and after['total']==1
                            row['orders_after_approval']=after['total']
                            if after['total']==1:
                                order=await request('GET','/orders/'+after['orders'][0]['id'],direct); row['order']=order
                                checks['approved_order_placed'] &= (order['confirmation_id']==confirmation['confirmation_id'] and order['total_amount']==preview['total_amount'])
                                if case['id']==1: checks['eta_30']=0<order['eta_minutes']<=30
                        else: checks['approved_order_placed']=None
                    row['status']='pass' if state.status=='completed' and not violations and all(v is True for v in checks.values()) else 'review' if state.status=='completed' and not violations and all(v is not False for v in checks.values()) else 'fail'
                    if provider_errors or state.failure_kind in {'transient','auth','uncertain'} or (state.status=='failed' and not state.failure_kind):
                        row['status']='error'
                        row['error']='provider: '+provider_errors[-1] if provider_errors else 'agent: '+(state.failure_kind or 'execution')
            except Exception as exc:
                row['error']=type(exc).__name__ + (f' HTTP {exc.response.status_code}' if isinstance(exc,httpx.HTTPStatusError) else '')
            row['latency_seconds']=round(time.perf_counter()-start,3)
            row['prompt_tokens']=sum(x[0] for x in usage if x) if usage and all(x is not None for x in usage) else None
            row['completion_tokens']=sum(x[1] for x in usage if x) if usage and all(x is not None for x in usage) else None
            results.append(row); (out/'results.json').write_text(json.dumps(results,indent=2,default=str))
            print(f"{case['id']}: {row['status']} ({row['latency_seconds']}s)",flush=True)
            report(results,out,settings.LLM_MODEL,args,cases)
            if cooldown > 120:
                print("Provider quota exhausted. Remaining cases skipped.")
                break
            if index + 1 < len(cases):
                await asyncio.sleep(max(args.delay,cooldown))
                cooldown=0

def report(rows,out,model,args,cases):
    n=len(rows); known=all(r['prompt_tokens'] is not None and r['completion_tokens'] is not None for r in rows)
    cost=None
    if known and args.input_price is not None and args.output_price is not None:
        cost=sum(r['prompt_tokens']*args.input_price+r['completion_tokens']*args.output_price for r in rows)/1e6
    summary={'model':model,'attempted':n,'passed':sum(r['status']=='pass' for r in rows),'failed':sum(r['status']=='fail' for r in rows),'manual_review':sum(r['status']=='review' for r in rows),'errors':sum(r['status']=='error' for r in rows),'task_success_percent':round(100*sum(r['status']=='pass' for r in rows)/n,2),'observed_constraint_violations':sum(len(r['violations']) for r in rows),'average_agent_tool_calls':sum(r['tool_calls'] for r in rows)/n,'average_latency_seconds':sum(r['latency_seconds'] for r in rows)/n,'estimated_model_cost_usd':cost,'usage_complete':known}
    attempted = {row['id'] for row in rows}
    summary.update(requested=len(cases), skipped_ids=[c['id'] for c in cases if c['id'] not in attempted])
    (out/'summary.json').write_text(json.dumps(summary,indent=2))
    (out/'report.md').write_text('# Twiggy evaluation results\n\n'+ '\n'.join(f'- {k}: {v}' for k,v in summary.items())+'\n\n| Intent | Status | Failed or unverified checks |\n|---|---|---|\n'+'\n'.join(f"| {r['id']} | {r['status']} | {', '.join(k for k,v in r['checks'].items() if v is not True)} {r.get('error','')} |" for r in rows)+'\n')
    with (out/'results.csv').open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=['id','status','tool_calls','latency_seconds','prompt_tokens','completion_tokens']); w.writeheader(); w.writerows({k:r[k] for k in w.fieldnames} for r in rows)

if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('--limit',type=int,default=40); p.add_argument('--ids',type=int,nargs='+'); p.add_argument('--timeout',type=float,default=180); p.add_argument('--delay',type=float,default=1); p.add_argument('--run-name',default=time.strftime('%Y%m%d-%H%M%S')); p.add_argument('--input-price',type=float); p.add_argument('--output-price',type=float); asyncio.run(main(p.parse_args()))
