import React from "react";
import SharedAccountPrompt from "../../components/SharedAccountPrompt";

export default function SuperBowlSquaresSignUp() {
    return <SharedAccountPrompt
        poolName="Super Bowl Squares"
        continuePath="/superbowlsquares/grid"
        accent="#0369a1"
    />;
}
