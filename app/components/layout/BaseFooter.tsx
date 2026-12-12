"use client";

const BaseFooter = () => {
    return (
        <footer className="border-t border-border">
            <div className="container flex flex-col items-center justify-between gap-2 py-6 text-base text-muted-foreground sm:flex-row">
                <p>
                    Made for{" "}
                    <span className="font-medium text-foreground">
                        Ishaq Technical Solution
                    </span>
                </p>
                <p>
                    By{" "}
                    <span className="font-medium text-foreground">
                        Mohsina Abbas
                    </span>
                </p>
            </div>
        </footer>
    );
};

export default BaseFooter;
