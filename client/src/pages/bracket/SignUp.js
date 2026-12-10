import React from "react";
import SharedAccountPrompt from "../../components/SharedAccountPrompt";

export default function BracketSignUp() {
    return <SharedAccountPrompt poolName="NCAA Tournament Bracket" continuePath="/bracket/mybracket" />;
}
