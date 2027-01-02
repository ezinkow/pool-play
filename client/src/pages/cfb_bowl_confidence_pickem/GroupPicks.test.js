import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import useAuth from "../../hooks/useAuth";
import useTeamColors from "../../hooks/useNCAATeamColors";
import CfbBowlConfidenceMatrix from "./GroupPicks";

jest.mock("axios", () => ({ get: jest.fn() }));
jest.mock("../../hooks/useAuth", () => jest.fn());
jest.mock("../../hooks/useNCAATeamColors", () => jest.fn());

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

it("renders the matrix with compact game columns and sorts by max possible points", async () => {
    const matrixRow = {
        game_id: 1,
        bowl_game: "College Football Playoff Quarterfinal at the Chick-fil-A Peach Bowl",
        away_team: "Away",
        home_team: "Home",
        game_date: "2026-12-01T20:00:00Z",
        status: "STATUS_FINAL",
        winner: "Away",
        user_id: 42,
        user_name: "Matrix Participant",
        picked_team: "Away",
        confidence_points: 2,
        pick_status: "win",
    };
    const secondMatrixRow = {
        ...matrixRow,
        user_id: 43,
        user_name: "Max Points Participant",
        picked_team: "Home",
        confidence_points: 3,
        pick_status: "loss",
    };
    axios.get.mockImplementation(url => Promise.resolve({
        data: url.endsWith("/matrix")
            ? [matrixRow, secondMatrixRow]
            : [
                { user_id: 42, total_points: 2, max_possible_points: 5 },
                { user_id: 43, total_points: 1, max_possible_points: 10 },
            ],
    }));
    useAuth.mockReturnValue({
        user: { id: 42, name: "Matrix Participant", is_admin: true },
        loading: false,
    });
    useTeamColors.mockReturnValue({ teamColors: {}, loading: false });
    localStorage.setItem("token", "test-token");

    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => {
        root.render(
            <MemoryRouter>
                <CfbBowlConfidenceMatrix />
            </MemoryRouter>
        );
        await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(container.textContent).toContain("Matrix Participant");
    expect(container.textContent).toContain("(You)");
    expect(container.textContent).toContain("Max possible: 5 pts");
    const playerNames = () => Array.from(
        container.querySelectorAll("tbody .pickem-matrix-player-name"),
        element => element.textContent
    );
    expect(playerNames()[0]).toContain("Matrix Participant");
    expect(container.querySelector("colgroup col:nth-child(2)").style.width).toBe("100px");
    const bowlTitle = container.querySelector("thead th:nth-child(2) [title]");
    expect(bowlTitle.textContent).toBe(matrixRow.bowl_game);
    expect(bowlTitle.style.whiteSpace).toBe("normal");
    expect(bowlTitle.style.display).toBe("-webkit-box");

    const sortButton = container.querySelector('button[aria-label^="Sort by maximum possible points"]');
    await act(async () => sortButton.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(playerNames()[0]).toContain("Max Points Participant");
    expect(sortButton.getAttribute("aria-label")).toContain("ascending");

    await act(async () => sortButton.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(playerNames()[0]).toContain("Matrix Participant");

    const matrixRowElement = container.querySelector("tbody tr");
    const playerCell = matrixRowElement.querySelector("td");
    expect(matrixRowElement.classList.contains("is-current-user")).toBe(true);
    expect(playerCell.classList.contains("pickem-matrix-player-cell")).toBe(true);
    expect(matrixRowElement.style.backgroundColor).toBe("rgb(239, 246, 255)");
    expect(playerCell.style.backgroundColor).toBe("rgb(219, 234, 254)");

    await act(async () => root.unmount());
    localStorage.removeItem("token");
});
