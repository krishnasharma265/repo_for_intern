import {
    commerceService,
    CommerceAuthError
} from "../src/services/commerce.service.js";


async function main() {

    const email = process.env.TEST_USER_EMAIL;

    const password = process.env.TEST_USER_PASSWORD;


    if (!email || !password) {

        throw new Error(
            "TEST_USER_EMAIL and TEST_USER_PASSWORD are required"
        );

    }


    console.log("Testing valid credentials...");


    const user = await commerceService.authenticate(
        email,
        password
    );


    console.log("Authentication successful");

    console.log({
        id: user.id,
        name: user.name
    });


    console.log("\nTesting invalid credentials...");


    try {

        await commerceService.authenticate(
            email,
            "intentionally-invalid-password"
        );

        throw new Error(
            "Invalid credentials were accepted"
        );

    } catch (error) {

        if (
            error instanceof CommerceAuthError &&
            error.statusCode === 401
        ) {

            console.log(
                "PASS: Invalid credentials rejected"
            );

        } else {

            throw error;

        }

    }


    console.log("\nAll authentication tests passed");

}


main().catch((error) => {

    console.error(
        error instanceof Error
            ? error.message
            : "Authentication test failed"
    );

    process.exitCode = 1;

});