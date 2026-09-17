
import React from "react";
import { Link } from "react-router-dom";

const NotFound = () => {
    return (
        <main
            style={{
                minHeight: "70vh",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "40px 20px",
                textAlign: "center",
            }}
        >
            <div>

                <div
                    style={{
                        fontSize: "90px",
                        fontWeight: "800",
                        lineHeight: "1",
                        marginBottom: "20px",
                    }}
                >
                    404
                </div>

                <h1>
                    Page Not Found
                </h1>

                <p>
                    Sorry, the page you are looking
                    for does not exist.
                </p>

                <Link
                    to="/"
                    style={{
                        display: "inline-block",
                        marginTop: "20px",
                        padding: "12px 24px",
                        textDecoration: "none",
                        borderRadius: "8px",
                        border: "1px solid currentColor",
                    }}
                >
                    Back to Home
                </Link>

            </div>
        </main>
    );
};

export default NotFound;

