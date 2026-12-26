import type {

    PostgresOAuthServerModel

} from "../models/postgres-oauth.model.js";


const CLEANUP_INTERVAL_MS = 15 * 60 * 1000;


export function startCleanupJob(

    model: PostgresOAuthServerModel

): () => Promise<void> {

    let stopped = false;

    let running: Promise<void> | undefined;


    async function cleanup(): Promise<void> {

        try {

            const result = await model.purgeExpired();


            console.log(

                "[OAuth Cleanup]",

                result

            );

        } catch (error) {

            console.error(

                "[OAuth Cleanup] Failed:",

                error instanceof Error
                    ? error.message
                    : "Unknown error"

            );

        }

    }


    function run(): void {

        if (stopped || running) {

            return;

        }


        running = cleanup().finally(() => {

            running = undefined;

        });

    }


    const timer = setInterval(

        run,

        CLEANUP_INTERVAL_MS

    );


    timer.unref();


    // Run once immediately after startup.

    run();


    return async () => {

        stopped = true;

        clearInterval(timer);

        await running;

    };

}