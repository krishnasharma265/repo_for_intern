import { randomBytes } from "node:crypto";


interface AuthorizationTransaction {

    id: string;

    params: Record<string, string>;

    clientName: string;

    expiresAt: number;

}


const TRANSACTION_TTL_MS = 5 * 60 * 1000;

const MAX_TRANSACTIONS = 10000;


class AuthorizationStore {

    private readonly transactions = new Map<
        string,
        AuthorizationTransaction
    >();


    constructor() {

        const timer = setInterval(
            () => this.cleanup(),
            60000
        );

        timer.unref();

    }


    create(
        params: Record<string, string>,
        clientName: string
    ): AuthorizationTransaction {

        this.cleanup();

        if (this.transactions.size >= MAX_TRANSACTIONS) {

            throw new Error(
                "Authorization transaction capacity exceeded"
            );

        }

        const transaction: AuthorizationTransaction = {

            id: randomBytes(32).toString("hex"),

            params: { ...params },

            clientName,

            expiresAt: Date.now() + TRANSACTION_TTL_MS

        };

        this.transactions.set(
            transaction.id,
            transaction
        );

        return transaction;

    }


    consume(
        id: string
    ): AuthorizationTransaction | null {

        const transaction = this.transactions.get(id);

        if (!transaction) {

            return null;

        }

        this.transactions.delete(id);

        if (Date.now() >= transaction.expiresAt) {

            return null;

        }

        return transaction;

    }


    private cleanup(): void {

        const now = Date.now();

        for (const [id, transaction] of this.transactions) {

            if (now >= transaction.expiresAt) {

                this.transactions.delete(id);

            }

        }

    }

}


export const authorizationStore = new AuthorizationStore();