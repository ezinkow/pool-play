import React from "react";
import SharedAccountPrompt from "../../components/SharedAccountPrompt";

export default function TourneyPickemSignUp() {
    return <SharedAccountPrompt poolName="NCAA Tournament Pick'em" continuePath="/tourneypickem/picks" />;
}
