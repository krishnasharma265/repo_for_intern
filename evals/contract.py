"""Check evaluator endpoint and mandatory MCP tool names independently."""
import asyncio, os
from pathlib import Path
import httpx
from dotenv import load_dotenv
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

async def main():
    load_dotenv(Path(__file__).with_name('.env'))
    base=os.environ['EVAL_COMMERCE_URL'].rstrip('/')
    url=os.environ['EVAL_MCP_URL']
    async with httpx.AsyncClient(timeout=60) as h:
        r=await h.post(base+'/api/eval/token',json={'diet':'veg','allergens':['peanut'],'city':'Bengaluru','budget':500}); r.raise_for_status(); token=r.json()['token']
    async with httpx.AsyncClient(headers={'Authorization':'Bearer '+token},timeout=60) as h:
        async with streamable_http_client(url=url,http_client=h) as (read,write):
            async with ClientSession(read,write) as s:
                await s.initialize()
                names = {tool.name for tool in (await s.list_tools()).tools}
                required = {
                    'search_restaurants', 'get_restaurant_menu', 'search_dishes',
                    'add_cart_item', 'get_cart', 'preview_checkout', 'place_order',
                    'get_order_status', 'cancel_order',
                }
                if not required <= names:
                    raise RuntimeError(f'Missing tools: {sorted(required - names)}')
                for name in ('whoami', 'get_cart'):
                    result = await s.call_tool(name, {})
                    if result.is_error:
                        raise RuntimeError(f'Evaluation user failed {name}')
                print(f'Contract passed ({len(names)} tools, authenticated identity and cart)')
if __name__=='__main__': asyncio.run(main())
