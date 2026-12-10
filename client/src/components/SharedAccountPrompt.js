import React from "react";

export default function SharedAccountPrompt({ poolName, continuePath, accent = "#13447a" }) {
    return (
        <div style={{ padding: "108px 16px 80px", backgroundColor: "#f8fafc", minHeight: "100vh" }}>
            <div style={{
                maxWidth: 520,
                margin: "0 auto",
                padding: "32px 24px",
                background: "white",
                borderRadius: 16,
                boxShadow: "0 4px 24px rgba(0,0,0,0.08)",
                textAlign: "center",
            }}>
                <h2 style={{ color: accent, marginBottom: 8 }}>{poolName}</h2>
                <p style={{ color: "#6b7280", fontSize: 14, marginBottom: 24 }}>
                    Pool Play uses one shared account. Create or log in to your account, then return here to join this pool.
                </p>
                <div style={{ display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
                    <a href="#/signup" style={{
                        padding: "10px 18px",
                        borderRadius: 8,
                        backgroundColor: accent,
                        color: "white",
                        fontWeight: 700,
                        textDecoration: "none",
                    }}>
                        Create Pool Play account
                    </a>
                    <a href={`#${continuePath}`} style={{
                        padding: "10px 18px",
                        borderRadius: 8,
                        border: `1px solid ${accent}`,
                        color: accent,
                        fontWeight: 700,
                        textDecoration: "none",
                    }}>
                        Continue to pool
                    </a>
                </div>
            </div>
        </div>
    );
}
