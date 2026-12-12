import React, { useState, useEffect } from "react";
import axios from "axios";
import toast, { Toaster } from "react-hot-toast";
import useAuth from "../../hooks/useAuth";
import useTeamColors from '../../hooks/useNCAATeamColors';
import PoolGatekeeper from "../../components/PoolGatekeeper";
import PoolEmoji from "../../components/PoolEmoji";
import initializeBowlConfidencePicks from "../../utils/initializeBowlConfidencePicks";
import compareBowlGamesBySpread from "../../utils/compareBowlGamesBySpread";
import compareBowlGamesByConfidence from "../../utils/compareBowlGamesByConfidence";

import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    TouchSensor,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const BLUE = "#013369";
const GOLD = "#c89d3c";
const RED = "#D50A0A";

// Sortable Single Row Component
function SortableGameRow({
    game,
    userPick,
    teamColors,
    totalGames,
    lockedConfidencePoints,
    handleTeamPick,
    handleQuickShift,
    handleConfidenceChange
}) {
    const {
        attributes,
        listeners,
        setNodeRef,
        setActivatorNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: game.id, disabled: game.isLocked });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        display: "flex",
        alignItems: "center",
        height: "46px",
        boxSizing: "border-box",
        background: game.isLocked ? "#f8fafc" : (isDragging ? "#e0f2fe" : "#ffffff"),
        border: isDragging ? `2px dashed ${BLUE}` : "1px solid #cbd5e1",
        borderRadius: 6,
        padding: "0 6px",
        gap: 6,
        boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
        cursor: game.isLocked ? "default" : "grab",
        opacity: isDragging ? 0.4 : 1,
        zIndex: isDragging ? 999 : 1,
        overflow: "hidden",
        touchAction: "pan-y"
    };

    const awayMeta = teamColors[game.away_team] || {};
    const homeMeta = teamColors[game.home_team] || {};
    const awayLogo = awayMeta.logo || game.away_logo;
    const homeLogo = homeMeta.logo || game.home_logo;

    const awayColor = awayMeta.primaryColor || game.away_color || "#1e3a8a";
    const awaySecondary = awayMeta.secondaryColor || game.away_secondary_color || "#cbd5e1";
    const homeColor = homeMeta.primaryColor || game.home_color || "#1e3a8a";
    const homeSecondary = homeMeta.secondaryColor || game.home_secondary_color || "#cbd5e1";

    const isAwayPicked = userPick.picked_team === game.away_team;
    const isHomePicked = userPick.picked_team === game.home_team;
    const displayDate = game.game_date ? new Date(game.game_date).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : "TBD";
    const favorite = game.favorite || "N/A";
    const spreadValue = game.spread !== null && game.spread !== undefined && game.spread !== ""
        ? Number(game.spread)
        : null;
    const spread = spreadValue !== null && Number.isFinite(spreadValue)
        ? (spreadValue === 0 ? "PK" : spreadValue.toString())
        : "N/A";
    const favoriteLine = spread === "N/A"
        ? "Spread not posted"
        : `${favorite} (${spread})`;
    const confidencePts = userPick.confidence_points || "";

    return (
        <div ref={setNodeRef} className="cfb-bowl-pick-row" style={style}>
            {/* Confidence Badge & Arrow Buttons */}
            <div className="cfb-bowl-confidence-badge" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "#f1f5f9", borderRadius: 4, border: "1px solid #cbd5e1", width: "84px", height: "34px", padding: "0 2px", flexShrink: 0, boxSizing: "border-box" }}>
                <button
                    ref={setActivatorNodeRef}
                    type="button"
                    {...attributes}
                    {...listeners}
                    aria-label={`Reorder ${game.bowl_game || "bowl game"}`}
                    title="Drag to reorder"
                    disabled={game.isLocked}
                    style={{
                        border: 0,
                        background: "transparent",
                        color: "#64748b",
                        cursor: game.isLocked ? "default" : "grab",
                        fontSize: "13px",
                        lineHeight: 1,
                        width: 16,
                        height: 30,
                        padding: 0,
                        flexShrink: 0,
                        touchAction: "none"
                    }}
                >
                    ⠿
                </button>
                <select
                    className="cfb-bowl-confidence-select cfb-bowl-confidence-value"
                    aria-label={`Confidence points for ${game.bowl_game || "bowl game"}`}
                    title="Assign confidence points"
                    value={confidencePts ? String(confidencePts) : ""}
                    disabled={game.isLocked}
                    onPointerDown={event => event.stopPropagation()}
                    onChange={event => handleConfidenceChange(game.id, event.target.value)}
                    style={{
                        width: 44,
                        height: 26,
                        padding: "0 1px",
                        border: "1px solid #cbd5e1",
                        borderRadius: 4,
                        background: "white",
                        color: BLUE,
                        fontSize: "11px",
                        fontWeight: 800,
                        flexShrink: 0
                    }}
                >
                    {!confidencePts && <option value="">-</option>}
                    {Array.from({ length: totalGames }, (_, index) => totalGames - index).map(points => (
                        <option
                            key={points}
                            value={points}
                            disabled={lockedConfidencePoints.has(points) && points !== Number(confidencePts)}
                        >
                            {points}
                        </option>
                    ))}
                </select>
                {!game.isLocked && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 1, justifyContent: "center" }}>
                        <div onPointerDown={(e) => e.stopPropagation()} onClick={() => handleQuickShift(game.id, "up")} style={{ fontSize: "9px", fontWeight: 900, cursor: "pointer", color: "#334155", lineHeight: 1 }}>▲</div>
                        <div onPointerDown={(e) => e.stopPropagation()} onClick={() => handleQuickShift(game.id, "down")} style={{ fontSize: "9px", fontWeight: 900, cursor: "pointer", color: "#334155", lineHeight: 1 }}>▼</div>
                    </div>
                )}
            </div>

            {/* Bowl Logo, Favorite, Spread & Date */}
            <div className="cfb-bowl-game-info" style={{ display: "flex", alignItems: "center", gap: 6, width: "165px", flexShrink: 0 }}>
                {game.bowl_logo && (
                    <img src={game.bowl_logo} alt="" style={{ width: 22, height: 22, objectFit: "contain", flexShrink: 0 }} />
                )}
                <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", lineHeight: 1.1, overflow: "hidden" }}>
                    <div style={{ fontSize: "10px", fontWeight: 800, color: "#0f172a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {game.bowl_game || "Bowl Game"}
                    </div>
                    <div title={favoriteLine} style={{ fontSize: "9px", color: "#475569", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {spread === "N/A" ? favoriteLine : `Favorite: ${favoriteLine}`}
                    </div>
                    <div style={{ fontSize: "9px", color: game.isLocked ? RED : "#64748b" }}>
                        {displayDate} {game.isLocked && "🔒"}
                    </div>
                </div>
            </div>

            {/* Away Team Box */}
            <div
                className="cfb-bowl-team-option"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => !game.isLocked && handleTeamPick(game.id, game.away_team, game.game_date)}
                style={{
                    flex: 1,
                    backgroundImage: `linear-gradient(135deg, ${awayColor}26 0%, ${awaySecondary}26 50%, #f8fafc 100%)`,
                    backgroundColor: "transparent",
                    borderRadius: 6,
                    border: isAwayPicked ? `2px solid #0284c7` : `1px solid ${awayColor}55`,
                    height: "34px",
                    cursor: game.isLocked ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    boxSizing: "border-box",
                    overflow: "hidden",
                    padding: "0 6px",
                    position: "relative",
                    boxShadow: isAwayPicked ? `0 0 8px rgba(2, 132, 199, 0.3), inset 0 0 6px ${awayColor}` : "none",
                    transition: "border 0.2s ease, box-shadow 0.2s ease",
                    backgroundRepeat: "no-repeat"
                }}
            >
                <div
                    className="cfb-bowl-team-fill"
                    aria-hidden="true"
                    style={{
                        backgroundColor: awayColor,
                        transform: isAwayPicked ? "scaleX(1)" : "scaleX(0)"
                    }}
                />
                {awayLogo && (
                    <div
                        className="cfb-bowl-team-logo-frame"
                        style={{
                            background: awaySecondary,
                            borderRadius: 4,
                            padding: "2px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            border: `1px solid ${awayColor}`,
                            width: 20,
                            height: 20,
                            flexShrink: 0
                        }}
                    >
                        <img className="cfb-bowl-team-logo" src={awayLogo} alt="" style={{ width: 14, height: 14, objectFit: "contain", display: "block" }} />
                    </div>
                )}
                <span className="cfb-bowl-team-name" style={{ fontSize: "11px", fontWeight: isAwayPicked ? 800 : 600, color: isAwayPicked ? "#ffffff" : "#0f172a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {game.away_team}
                </span>
            </div>

            {/* Home Team Box */}
            <div
                className="cfb-bowl-team-option"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => !game.isLocked && handleTeamPick(game.id, game.home_team, game.game_date)}
                style={{
                    flex: 1,
                    backgroundImage: `linear-gradient(135deg, ${homeColor}26 0%, ${homeSecondary}26 50%, #f8fafc 100%)`,
                    backgroundColor: "transparent",
                    borderRadius: 6,
                    border: isHomePicked ? `2px solid #0284c7` : `1px solid ${homeColor}55`,
                    height: "34px",
                    cursor: game.isLocked ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    boxSizing: "border-box",
                    overflow: "hidden",
                    padding: "0 6px",
                    position: "relative",
                    boxShadow: isHomePicked ? `0 0 8px rgba(2, 132, 199, 0.3), inset 0 0 6px ${homeColor}` : "none",
                    transition: "border 0.2s ease, box-shadow 0.2s ease",
                    backgroundRepeat: "no-repeat"
                }}
            >
                <div
                    className="cfb-bowl-team-fill"
                    aria-hidden="true"
                    style={{
                        backgroundColor: homeColor,
                        transform: isHomePicked ? "scaleX(1)" : "scaleX(0)"
                    }}
                />
                {homeLogo && (
                    <div
                        className="cfb-bowl-team-logo-frame"
                        style={{
                            background: homeSecondary,
                            borderRadius: 4,
                            padding: "2px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            border: `1px solid ${homeColor}`,
                            width: 20,
                            height: 20,
                            flexShrink: 0
                        }}
                    >
                        <img className="cfb-bowl-team-logo" src={homeLogo} alt="" style={{ width: 14, height: 14, objectFit: "contain", display: "block" }} />
                    </div>
                )}
                <span className="cfb-bowl-team-name" style={{ fontSize: "11px", fontWeight: isHomePicked ? 800 : 600, color: isHomePicked ? "#ffffff" : "#0f172a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {game.home_team}
                </span>
            </div>
        </div>
    );
}

export default function CfbBowlConfidencePicks() {
    const { user, loading: authLoading } = useAuth();
    const [games, setGames] = useState([]);
    const [picks, setPicks] = useState({});
    const [stalePickIds, setStalePickIds] = useState([]);
    const [poolTitle, setPoolTitle] = useState("Bowl Confidence Pick'em");
    const [loading, setLoading] = useState(true);
    const [sortBy, setSortBy] = useState("confidence_asc");
    const [autoStrategy, setAutoStrategy] = useState("kickoff_desc");

    const token = localStorage.getItem("token");
    const { teamColors, loading: colorsLoading } = useTeamColors(token);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    useEffect(() => {
        if (!token) return;

        axios.get("/api/settings/active-states", {
            headers: { Authorization: `Bearer ${token}` }
        })
            .then(res => {
                const pool = res.data.find(p => p.game_key === "cfb_bowl_pickem");
                if (pool && pool.title) setPoolTitle(pool.title);
            })
            .catch(err => console.error("Failed to load pool settings", err));

        setLoading(true);
        axios.get("/api/cfb_bowl_pickem", {
            headers: { Authorization: `Bearer ${token}` }
        })
            .then(res => {
                const fetchedGames = res.data.games || res.data || [];
                const existingPicks = res.data.userPicks || {};

                const initializedPicks = initializeBowlConfidencePicks(fetchedGames, existingPicks);
                const invalidPickIds = fetchedGames
                    .filter(game => existingPicks[game.id]?.picked_team && !initializedPicks[game.id]?.picked_team)
                    .map(game => String(game.id));

                setGames(fetchedGames);
                setPicks(initializedPicks);
                setStalePickIds(invalidPickIds);
            })
            .catch(err => {
                console.error("Failed to load bowl games", err);
                toast.error("Failed to load bowl games");
            })
            .finally(() => setLoading(false));
    }, [token]);

    const totalGames = games.length;
    const totalSelectedCount = Object.values(picks).filter(p => p.picked_team).length;
    const remainingPicksCount = totalGames - totalSelectedCount;

    const handleTeamPick = (gameId, team, gameDate) => {
        if (gameDate && new Date() >= new Date(gameDate)) {
            toast.error("This bowl game has already started. Pick is locked.");
            return;
        }

        setPicks(prev => {
            const currentPicked = prev[gameId]?.picked_team;
            const newPickedTeam = currentPicked === team ? null : team;

            return {
                ...prev,
                [gameId]: {
                    ...prev[gameId],
                    picked_team: newPickedTeam,
                    confidence_points: prev[gameId]?.confidence_points || ""
                }
            };
        });
        setStalePickIds(prev => prev.filter(id => id !== String(gameId)));
    };

    const handleDragEnd = (event) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        const oldIndex = sortedGames.findIndex(g => g.id === active.id);
        const newIndex = sortedGames.findIndex(g => g.id === over.id);

        if (oldIndex === -1 || newIndex === -1) return;

        const newSortedGames = arrayMove(sortedGames, oldIndex, newIndex);

        setPicks(prev => {
            const copy = { ...prev };
            let pts = newSortedGames.length;
            newSortedGames.forEach(game => {
                const isLocked = game.game_date && new Date() >= new Date(game.game_date);
                if (!isLocked) {
                    if (!copy[game.id]) copy[game.id] = {};
                    copy[game.id].confidence_points = pts;
                }
                pts--;
            });
            return copy;
        });

        setSortBy("confidence_desc");
        toast.success("Rankings updated! Don't forget to save.");
    };

    const handleQuickShift = (gameId, direction) => {
        const currentGame = games.find(g => g.id === gameId);
        if (currentGame?.game_date && new Date() >= new Date(currentGame.game_date)) {
            toast.error("Game is locked.");
            return;
        }

        const currentPts = Number(picks[gameId]?.confidence_points);
        if (!currentPts) return;

        const targetPts = direction === "up" ? currentPts + 1 : currentPts - 1;
        if (targetPts < 1 || targetPts > totalGames) return;

        const targetGameId = Object.keys(picks).find(
            gId => Number(picks[gId]?.confidence_points) === targetPts
        );

        if (targetGameId) {
            setPicks(prev => ({
                ...prev,
                [gameId]: { ...prev[gameId], confidence_points: targetPts },
                [targetGameId]: { ...prev[targetGameId], confidence_points: currentPts }
            }));
            setSortBy("confidence_desc");
        }
    };

    const handleAutoAssign = () => {
        if (games.length === 0) return;

        const confirmed = window.confirm(
            "⚠️ Warning: Auto-assigning will completely overwrite your current confidence point rankings. Are you sure you want to proceed?"
        );
        if (!confirmed) return;

        let sortedList = [...games];

        if (autoStrategy === "kickoff_desc") {
            sortedList.sort((a, b) => new Date(b.game_date || 0) - new Date(a.game_date || 0));
        } else if (autoStrategy === "kickoff_asc") {
            sortedList.sort((a, b) => new Date(a.game_date || 0) - new Date(b.game_date || 0));
        } else if (autoStrategy === "spread_desc") {
            sortedList.sort((a, b) => compareBowlGamesBySpread(a, b, "desc"));
        } else if (autoStrategy === "spread_asc") {
            sortedList.sort(compareBowlGamesBySpread);
        } else if (autoStrategy === "bowl_asc") {
            sortedList.sort((a, b) => (a.bowl_game || "").localeCompare(b.bowl_game || ""));
        } else if (autoStrategy === "bowl_desc") {
            sortedList.sort((a, b) => (b.bowl_game || "").localeCompare(a.bowl_game || ""));
        } else if (autoStrategy === "random") {
            sortedList.sort(() => Math.random() - 0.5);
        }

        const updatedPicks = { ...picks };
        let pts = sortedList.length;

        sortedList.forEach(game => {
            const isLocked = game.game_date && new Date() >= new Date(game.game_date);
            if (!isLocked) {
                if (!updatedPicks[game.id]) updatedPicks[game.id] = {};
                updatedPicks[game.id].confidence_points = pts--;
            }
        });

        setPicks(updatedPicks);
        toast.success("Confidence points auto-assigned successfully!");
    };

    const sortedGames = [...games].map(g => ({
        ...g,
        isLocked: g.game_date && new Date() >= new Date(g.game_date)
    })).sort((a, b) => {
        const dateA = a.game_date ? new Date(a.game_date).getTime() : 0;
        const dateB = b.game_date ? new Date(b.game_date).getTime() : 0;

        if (sortBy === "confidence_desc") {
            return compareBowlGamesByConfidence(a, b, picks, "desc");
        } else if (sortBy === "confidence_asc") {
            return compareBowlGamesByConfidence(a, b, picks);
        } else if (sortBy === "kickoff_asc") {
            return dateA - dateB;
        } else if (sortBy === "kickoff_desc") {
            return dateB - dateA;
        } else if (sortBy === "spread_desc") {
            return compareBowlGamesBySpread(a, b, "desc");
        } else if (sortBy === "spread_asc") {
            return compareBowlGamesBySpread(a, b);
        } else if (sortBy === "bowl_asc") {
            return (a.bowl_game || "").localeCompare(b.bowl_game || "");
        } else if (sortBy === "bowl_desc") {
            return (b.bowl_game || "").localeCompare(a.bowl_game || "");
        }
        return 0;
    });

    const lockedConfidencePoints = new Set(
        sortedGames
            .filter(game => game.isLocked)
            .map(game => Number(picks[game.id]?.confidence_points))
            .filter(points => Number.isInteger(points) && points > 0)
    );

    const handleConfidenceChange = (gameId, targetValue) => {
        const targetPoints = Number(targetValue);
        const currentPoints = Number(picks[gameId]?.confidence_points);
        if (!Number.isInteger(currentPoints) || currentPoints < 1 || currentPoints > totalGames) {
            toast.error("This matchup does not have a valid confidence rank.");
            return;
        }
        if (!Number.isInteger(targetPoints) || targetPoints < 1 || targetPoints > totalGames || targetPoints === currentPoints) {
            return;
        }

        const targetEntry = Object.entries(picks).find(([otherGameId, pick]) => (
            otherGameId !== String(gameId) && Number(pick.confidence_points) === targetPoints
        ));
        if (targetEntry) {
            const targetGame = sortedGames.find(game => String(game.id) === targetEntry[0]);
            if (targetGame?.isLocked) {
                toast.error("That confidence value belongs to a locked game.");
                return;
            }
        }

        setPicks(prev => {
            const updatedPicks = {
                ...prev,
                [gameId]: {
                    ...prev[gameId],
                    confidence_points: targetPoints
                }
            };

            if (targetEntry) {
                const [targetGameId] = targetEntry;
                updatedPicks[targetGameId] = {
                    ...prev[targetGameId],
                    confidence_points: currentPoints
                };
            }

            return updatedPicks;
        });
        setSortBy("confidence_desc");
        toast.success("Confidence points updated. Don't forget to save.");
    };

    const handleSubmit = async () => {
        if (remainingPicksCount > 0) {
            const proceed = window.confirm(`⚠️ You still have ${remainingPicksCount} unpicked game(s). Do you want to submit your current picks anyway?`);
            if (!proceed) return;
        }

        const invalidGames = games.filter(game => {
            const pickedTeam = picks[game.id]?.picked_team;
            return pickedTeam && pickedTeam !== game.home_team && pickedTeam !== game.away_team;
        });
        if (invalidGames.length > 0) {
            const invalidIds = invalidGames.map(game => String(game.id));
            setPicks(prev => {
                const updated = { ...prev };
                invalidIds.forEach(gameId => {
                    updated[gameId] = { ...updated[gameId], picked_team: null };
                });
                return updated;
            });
            setStalePickIds(prev => Array.from(new Set([...prev, ...invalidIds])));
            toast.error("Some saved picks no longer match their matchups. They were cleared; select a current team and submit again.");
            return;
        }

        const formattedPicks = games.map(game => ({
            game_id: Number(game.id),
            picked_team: picks[game.id]?.picked_team || null,
            confidence_points: Number(picks[game.id]?.confidence_points)
        }));

        try {
            await axios.post("/api/cfb_bowl_pickem/picks", {
                picks: formattedPicks
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setStalePickIds([]);
            toast.success("Bowl confidence rankings saved successfully!");
            setTimeout(() => { window.location.hash = "#/bowlpickem/mypicks"; }, 1500);
        } catch (err) {
            console.error("Save Bowl Picks Error:", err);
            if (err.response?.data?.reason === "team_mismatch" && err.response.data.game_id !== undefined) {
                try {
                    const refreshResponse = await axios.get("/api/cfb_bowl_pickem", {
                        headers: { Authorization: `Bearer ${token}` }
                    });
                    const refreshedGames = refreshResponse.data.games || refreshResponse.data || [];
                    const combinedPicks = {
                        ...(refreshResponse.data.userPicks || {}),
                        ...picks
                    };
                    const refreshedPicks = initializeBowlConfidencePicks(refreshedGames, combinedPicks);
                    const invalidGameId = String(err.response.data.game_id);
                    if (refreshedPicks[invalidGameId]) {
                        refreshedPicks[invalidGameId] = {
                            ...refreshedPicks[invalidGameId],
                            picked_team: null
                        };
                    }

                    const invalidPickIds = refreshedGames
                        .filter(game => combinedPicks[game.id]?.picked_team && !refreshedPicks[game.id]?.picked_team)
                        .map(game => String(game.id));
                    setGames(refreshedGames);
                    setPicks(refreshedPicks);
                    setStalePickIds(prev => Array.from(new Set([
                        ...prev,
                        ...invalidPickIds,
                        invalidGameId
                    ])));
                    toast.error("The matchup changed since this page loaded. We refreshed it and cleared outdated picks; select current teams and submit again.");
                } catch (refreshError) {
                    console.error("Failed to refresh changed bowl matchup:", refreshError);
                    toast.error("The matchup changed, but it could not be refreshed. Reload the page before submitting again.");
                }
                return;
            }
            toast.error(err.response?.data?.error || "Failed to submit bowl picks");
        }
    };

    if (authLoading || loading || colorsLoading) return <div style={{ textAlign: "center", padding: 50 }}>Loading compact matchups...</div>;

    return (
        <PoolGatekeeper user={user} gameKey="cfb_bowl_pickem" >
            <div className="cfb-bowl-picks-page" style={{ maxWidth: 850, margin: "0 auto", padding: "12px 8px", paddingBottom: 100, paddingTop: 16 }}>
                <Toaster />

                {/* Sticky Header Summary Bar */}
                <div className="cfb-bowl-sticky-summary" style={{
                    position: "sticky",
                    top: "48px",
                    zIndex: 99,
                    background: "#ffffff",
                    paddingTop: 10,
                    paddingBottom: 10,
                    borderBottom: "1px solid #e2e8f0",
                    boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.05)",
                    marginBottom: 12,
                    marginLeft: "-8px",
                    marginRight: "-8px",
                    paddingLeft: "8px",
                    paddingRight: "8px"
                }}>
                    <div style={{ textAlign: "center" }}>
                        <h2 style={{ color: BLUE, fontSize: "19px", margin: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                            <PoolEmoji gameKey="cfb_bowl_pickem" /> {poolTitle || "Bowl Confidence Pick'em"} <PoolEmoji gameKey="cfb_bowl_pickem" flip />
                        </h2>
                        <p style={{ color: "#666", marginTop: 2, marginBottom: 8, fontSize: "11px", lineHeight: 1.3 }}>
                           Pick winners straight up and assign confidence points to each matchup. The higher the confidence points, the more you believe in that pick.
                        </p>
                        <p style={{ color: "#666", marginTop: 2, marginBottom: 8, fontSize: "11px", lineHeight: 1.3 }}>
                            Use the rank dropdown, drag the ⠿ handle, or use ▲▼ to set confidence points. Click teams to select. Partial saves are allowed!<br />
                            <strong>Note: Changes do not save automatically; click Save Rankings to submit.</strong>
                        </p>

                        {stalePickIds.length > 0 && (
                            <div role="alert" style={{ background: "#fff7ed", color: "#9a3412", border: "1px solid #fdba74", borderRadius: 6, padding: "6px 8px", marginBottom: 8, fontSize: "11px", fontWeight: 700 }}>
                                {stalePickIds.length} saved pick(s) no longer match the current bowl teams. Please reselect those matchup(s).
                            </div>
                        )}

                        <div className="cfb-bowl-summary-actions" style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 8, flexWrap: "nowrap", overflowX: "auto", paddingBottom: 2 }}>
                            <div style={{ background: remainingPicksCount > 0 ? "#fef3c2" : "#f8fafc", color: remainingPicksCount > 0 ? "#b45309" : "#475569", padding: "4px 10px", borderRadius: 6, fontWeight: 700, fontSize: "11px", border: "1px solid #cbd5e1", whiteSpace: "nowrap" }}>
                                Picked: {totalSelectedCount}/{totalGames} {remainingPicksCount > 0 ? `(${remainingPicksCount} left)` : "✓ Complete"}
                            </div>
                            <button
                                onClick={handleSubmit}
                                style={{
                                    background: "#16a34a",
                                    color: "white",
                                    border: "1px solid #15803d",
                                    padding: "4px 12px",
                                    borderRadius: 6,
                                    fontSize: "11px",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                    whiteSpace: "nowrap",
                                    boxShadow: "0 2px 4px rgba(22,163,74,0.25)"
                                }}
                            >
                                Save Rankings
                            </button>
                        </div>
                    </div>
                </div>

                <div className="cfb-bowl-picks-controls" style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    background: "white",
                    padding: "10px 12px",
                    borderRadius: 10,
                    marginBottom: 14,
                    boxShadow: "0 2px 6px rgba(0,0,0,0.04)",
                    border: "1px solid #e2e8f0",
                    gap: 8,
                    flexWrap: "wrap"
                }}>
                    <div className="cfb-bowl-view-control" style={{ display: "flex", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
                        <span style={{ fontSize: "12px", fontWeight: 700, color: "#475569", whiteSpace: "nowrap" }}>View Order:</span>
                        <select
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                            style={{
                                padding: "5px 8px",
                                borderRadius: 6,
                                border: "1px solid #cbd5e1",
                                fontSize: "12px",
                                fontWeight: 600,
                                background: "#f8fafc",
                                cursor: "pointer",
                                color: "#0f172a",
                                width: "100%"
                            }}
                        >
                            <option value="confidence_desc">Highest Confidence First</option>
                            <option value="confidence_asc">Lowest Confidence First</option>
                            <option value="kickoff_asc">Kickoff: Earliest First</option>
                            <option value="kickoff_desc">Kickoff: Latest First</option>
                            <option value="spread_desc">Spread: Highest First</option>
                            <option value="spread_asc">Spread: Lowest First</option>
                            <option value="bowl_asc">Bowl Name (A-Z)</option>
                            <option value="bowl_desc">Bowl Name (Z-A)</option>
                        </select>
                    </div>

                    <div className="cfb-bowl-auto-control" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <span style={{ fontSize: "12px", fontWeight: 700, color: "#475569", whiteSpace: "nowrap" }}>Auto-Rank Picks:</span>
                        <select
                            className="cfb-bowl-auto-select"
                            value={autoStrategy}
                            onChange={(e) => setAutoStrategy(e.target.value)}
                            style={{ padding: "5px 8px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: "12px", fontWeight: 600, background: "#f8fafc", cursor: "pointer" }}
                        >
                            <option value="kickoff_desc">Kickoff: Latest First</option>
                            <option value="kickoff_asc">Kickoff: Earliest First</option>
                            <option value="spread_desc">Spread: Highest First</option>
                            <option value="spread_asc">Spread: Lowest First</option>
                            <option value="bowl_asc">Bowl Name (A-Z)</option>
                            <option value="bowl_desc">Bowl Name (Z-A)</option>
                            <option value="random">Random Shuffle</option>
                        </select>
                        <button
                            className="cfb-bowl-auto-button"
                            onClick={handleAutoAssign}
                            style={{ background: "#f1f5f9", color: BLUE, border: "1px solid #cbd5e1", padding: "5px 10px", borderRadius: 6, fontSize: "12px", fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}
                        >
                            Apply Auto-Rank
                        </button>
                    </div>
                </div>

                {/* Single Vertical List DndContext */}
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                    <SortableContext items={sortedGames.map(g => g.id)} strategy={verticalListSortingStrategy}>
                        <div className="cfb-bowl-picks-list" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                            {sortedGames.map(game => (
                                <SortableGameRow
                                    key={game.id}
                                    game={game}
                                    userPick={picks[game.id] || {}}
                                    teamColors={teamColors}
                                    totalGames={totalGames}
                                    lockedConfidencePoints={lockedConfidencePoints}
                                    handleTeamPick={handleTeamPick}
                                    handleQuickShift={handleQuickShift}
                                    handleConfidenceChange={handleConfidenceChange}
                                />
                            ))}
                        </div>
                    </SortableContext>
                </DndContext>

                {/* Bottom Save Action */}
                <div style={{ marginTop: 20 }}>
                    <button
                        onClick={handleSubmit}
                        style={{
                            width: "100%", padding: 12, backgroundColor: "#16a34a", color: "white",
                            borderRadius: 8, border: "none", fontWeight: 800, fontSize: "14px", cursor: "pointer",
                            boxShadow: "0 4px 12px rgba(22,163,74,0.35)", textTransform: "uppercase", letterSpacing: "0.5px"
                        }}
                    >
                        Save Bowl Confidence Rankings
                    </button>
                </div>
            </div>
        </PoolGatekeeper>
    );
}