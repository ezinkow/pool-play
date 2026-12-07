import React from "react";
import usePoolMetadata from "../hooks/usePoolMetadata";

export default function PoolEmoji({ gameKey, className, style, flip = false }) {
    const metadata = usePoolMetadata(gameKey);

    if (!metadata?.emoji) return null;

    return (
        <span className={[className, flip && "pool-emoji-flipped"].filter(Boolean).join(" ") || undefined} style={style} aria-hidden="true">
            {metadata.emoji}
        </span>
    );
}
