import React from "react";
import SharedAccountPrompt from "../../components/SharedAccountPrompt";

export default function TourneySquaresSignUp() {
    return <SharedAccountPrompt
        poolName="NCAA Tournament Squares"
        continuePath="/tourneysquares/grid"
        accent="#0369a1"
    />;
}
