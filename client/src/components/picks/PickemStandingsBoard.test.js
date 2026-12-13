import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PickemStandingsBoard from "./PickemStandingsBoard";

it("renders max possible points when enabled", () => {
    const markup = renderToStaticMarkup(
        <PickemStandingsBoard
            standings={[{
                user_id: 42,
                entry_name: "Matrix Participant",
                rank: 1,
                wins: 1,
                losses: 0,
                total_points: 12,
                max_possible_points: 36,
            }]}
            currentUser={{ id: 42 }}
            accentColor="#013369"
            lossColor="#D50A0A"
            showMaxPossible
        />
    );
    const container = document.createElement("div");
    container.innerHTML = markup;

    expect(container.querySelector(".pickem-standings-max-possible").textContent).toBe("36 pts");
    expect(container.querySelector(".pickem-standings-mobile-max-possible").textContent).toBe("Max: 36 pts");
});
