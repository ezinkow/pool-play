import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import toast, { Toaster } from "react-hot-toast";
import useAuth from "../../hooks/useAuth";
import PoolGatekeeper from "../../components/PoolGatekeeper";
import PickemStandingsBoard from "../../components/picks/PickemStandingsBoard";
import rankPickemStandings from "../../utils/rankPickemStandings";
import usePoolTitle from "../../hooks/usePoolTitle";

const BLUE = "#009CDE";
const RED = "#D50A0A";

export default function NcaabPickemAtsWeeklyStandings() {
    const { user: currentUser } = useAuth();
    const poolTitle = usePoolTitle("ncaab_pickem_ats_weekly", "Pick'em");
    const [searchParams, setSearchParams] = useSearchParams();

    const [currentWeek, setCurrentWeek] = useState(null);
    const [standings, setStandings] = useState([]);
    const [loading, setLoading] = useState(true);

    const token = localStorage.getItem("token");

    // Initialize week from URL query param (?week=X) or fallback to settings current_week
    useEffect(() => {
        if (!token) return;

        const urlWeek = searchParams.get("week");
        if (urlWeek) {
            setCurrentWeek(Number(urlWeek));
        } else {
            axios.get("/api/ncaab_pickem_ats_weekly/settings", {
                headers: { Authorization: `Bearer ${token}` }
            })
                .then(res => {
                    if (res.data && res.data.current_week) {
                        const activeWk = Number(res.data.current_week);
                        setCurrentWeek(activeWk);
                        setSearchParams({ week: activeWk }, { replace: true });
                    } else {
                        setCurrentWeek(2);
                        setSearchParams({ week: 2 }, { replace: true });
                    }
                })
                .catch(err => {
                    console.error("Failed to load pool settings", err);
                    setCurrentWeek(2);
                });
        }
    }, [token, searchParams]);

    // Fetch weekly standings whenever currentWeek changes
    useEffect(() => {
        if (!currentUser || currentWeek === null) return;
        const fetchStandings = async () => {
            setLoading(true);
            try {
                const { data } = await axios.get("/api/ncaab_pickem_ats_weekly/standings", {
                    params: { week: currentWeek },
                    headers: { Authorization: `Bearer ${token}` }
                });
                setStandings(data || []);
            } catch (err) {
                console.error("Failed to load pick'em weekly standings", err);
                toast.error("Failed to load leaderboard");
            } finally {
                setLoading(false);
            }
        };
        fetchStandings();
    }, [currentUser, currentWeek, token]);

    const handleWeekChange = (newWeek) => {
        setCurrentWeek(newWeek);
        setSearchParams({ week: newWeek });
    };

    const rankedStandings = useMemo(() => rankPickemStandings(standings), [standings]);

    if (loading || currentWeek === null) return <div style={{ textAlign: "center", padding: 50, color: "white" }}>Loading leaderboard...</div>;

    return (
        <PoolGatekeeper user={currentUser} gameKey="ncaab_pickem_ats_weekly">
            <div style={{ maxWidth: "900px", margin: "0 auto", padding: "8px", paddingBottom: '100px' }}>
                <Toaster />
                <div style={{ textAlign: "center", marginBottom: 20 }}>
                    <h2 style={{ color: BLUE, fontWeight: 900, fontSize: "26px", margin: 0 }}>{poolTitle} Standings (Week {currentWeek})</h2>
                    <p style={{ color: "#666", marginTop: 6, fontSize: "14px" }}>
                        Weekly leaderboard ranked by points for Week {currentWeek} (Best Bets count for 2 points).
                    </p>
                </div>

                {/* Week Selector Bar */}
                <div style={{ textAlign: "center", marginBottom: 2 }}>
                    <h3 style={{ color: "#0f172a", fontSize: "13px", margin: 0 }}>Select Week:</h3>
                </div>
                <div style={{
                    display: "flex",
                    justifyContent: "center",
                    width: "100%",
                    marginBottom: 20,
                    marginTop: 4
                }}>
                    <div style={{
                        display: "flex",
                        gap: 6,
                        flexWrap: "nowrap",
                        overflowX: "auto",
                        WebkitOverflowScrolling: "touch",
                        paddingBottom: 6,
                        maxWidth: "100%",
                        paddingLeft: 8,
                        paddingRight: 8
                    }}>
                        {[...Array(17)].map((_, i) => (
                            <button
                                key={i + 1}
                                onClick={() => handleWeekChange(i + 1)}
                                style={{
                                    padding: "6px 12px",
                                    borderRadius: 6,
                                    border: "1px solid #cbd5e1",
                                    backgroundColor: currentWeek === i + 1 ? BLUE : "white",
                                    color: currentWeek === i + 1 ? "white" : "#0f172a",
                                    cursor: "pointer",
                                    fontWeight: 700,
                                    flexShrink: 0,
                                    fontSize: "13px",
                                    boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                                    transition: "all 0.2s"
                                }}
                            >
                                Week {i + 1}
                            </button>
                        ))}
                    </div>
                </div>

                <PickemStandingsBoard
                    standings={rankedStandings}
                    currentUser={currentUser}
                    accentColor={BLUE}
                    lossColor={RED}
                />
            </div>
        </PoolGatekeeper>
    );
}