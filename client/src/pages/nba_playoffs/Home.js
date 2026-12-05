import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import toast, { Toaster } from "react-hot-toast";
import useAuth from "../../hooks/useAuth";
import Countdown from "./Countdown";
import PoolGatekeeper from "../../components/PoolGatekeeper";
import PoolJoinCard from "../../components/PoolJoinCard";
import PoolLoginPrompt from "../../components/PoolLoginPrompt";
import PoolRulesCard from "../../components/PoolRulesCard";
import usePoolMetadata from "../../hooks/usePoolMetadata";
import PoolHomeActions from "../../components/PoolHomeActions";
import { isPoolStarted as getIsPoolStarted } from "../../utils/poolStatus";

const GOLD = "#c89d3c";
const NAVY = "#0a1628";
const GAME_KEY = "nba_playoffs";

export default function Home() {
    const { user, loading: authLoading } = useAuth();
    const navigate = useNavigate();
    const poolMetadata = usePoolMetadata(GAME_KEY);
    const activeToken = localStorage.getItem("token");
    const [poolData, setPoolData] = useState(null);
    const [userEntry, setUserEntry] = useState(null);
    const [confirmLeave, setConfirmLeave] = useState(false);
    const [customEntryName, setCustomEntryName] = useState("");

    useEffect(() => {
        let cancelled = false;

        async function loadHomeData() {
            try {
                const { data } = await axios.get("/api/settings/active-states");
                if (!cancelled) {
                    setPoolData(data.find(pool => pool.game_key === GAME_KEY) || null);
                }
            } catch (err) {
                console.error("Failed to load NBA playoff settings", err);
            }

            if (!activeToken || !user) {
                if (!cancelled) setUserEntry(null);
                return;
            }

            try {
                const { data } = await axios.get(`/api/${GAME_KEY}/entries/me`, {
                    headers: { Authorization: `Bearer ${activeToken}` }
                });
                if (!cancelled) {
                    const entry = data.entry || null;
                    setUserEntry(entry);
                    if (entry?.entry_name) setCustomEntryName(entry.entry_name);
                }
            } catch (err) {
                console.error("Failed to load NBA playoff entry", err);
                if (err.response?.status === 401) {
                    toast.error("Session expired. Please log in again.");
                }
            }
        }

        loadHomeData();
        return () => { cancelled = true; };
    }, [activeToken, user]);

    const isPoolStarted = getIsPoolStarted(poolData, { requireActive: false });

    const handleJoinPool = async () => {
        if (!activeToken || !user) {
            navigate("/login");
            return;
        }
        if (isPoolStarted) {
            toast.error("Registration is closed.");
            return;
        }

        try {
            const { data } = await axios.post(`/api/${GAME_KEY}/entries/create`, {
                entry_name: customEntryName.trim() || user.name
            }, {
                headers: { Authorization: `Bearer ${activeToken}` }
            });
            setUserEntry({ user_id: user.id, entry_name: data.entry_name });
            toast.success("Successfully joined the NBA Playoff Pool!");
        } catch (err) {
            toast.error(err.response?.data?.error || "Failed to join the pool");
        }
    };

    const handleLeavePool = async () => {
        if (!activeToken) {
            navigate("/login");
            return;
        }
        try {
            await axios.delete(`/api/${GAME_KEY}/entries/me`, {
                headers: { Authorization: `Bearer ${activeToken}` }
            });
            setUserEntry(null);
            setConfirmLeave(false);
            toast.success("Successfully left the pool.");
        } catch (err) {
            toast.error(err.response?.data?.error || "Failed to leave the pool");
        }
    };

    if (authLoading) return null;

    return (
        <div style={{ width: "100%", maxWidth: "100vw", overflowX: "hidden", position: "relative" }}>
            <Toaster />
            <div style={{ width: "100%", padding: "0 12px", boxSizing: "border-box" }}>
                <Countdown />
            </div>
            <div className="container" style={{ textAlign: "center", padding: "0 16px", boxSizing: "border-box" }}>
                {!activeToken && <PoolLoginPrompt accentColor={NAVY} />}
                <PoolJoinCard
                    gameKey={GAME_KEY}
                    poolTitle={poolMetadata?.pool_title || "NBA Playoff Pool"}
                    userEntry={userEntry}
                    isPoolStarted={isPoolStarted}
                    confirmLeave={confirmLeave}
                    setConfirmLeave={setConfirmLeave}
                    handleJoinPool={handleJoinPool}
                    handleLeavePool={handleLeavePool}
                    customEntryName={customEntryName}
                    setCustomEntryName={setCustomEntryName}
                    user={user}
                    accentColor={poolMetadata?.accent_color || NAVY}
                    poolEmoji={poolMetadata?.emoji}
                    joinDescription="Pick every series, assign confidence points, and guess series lengths for bonus points."
                    joinButtonText="Join NBA Playoff Pool"
                />
                {(userEntry || user?.is_admin) && (
                    <PoolGatekeeper user={user} gameKey={GAME_KEY}>
                        <PoolHomeActions gameKey={GAME_KEY} />
                    </PoolGatekeeper>
                )}
                <a
                    href="https://www.nba.com/playoffs"
                    target="_blank"
                    rel="noreferrer"
                    className="btn-nba-bracket"
                    style={{
                        display: "inline-block",
                        padding: "12px 24px",
                        backgroundColor: NAVY,
                        color: "white",
                        border: "none",
                        borderRadius: 8,
                        fontSize: 15,
                        fontWeight: 700,
                        cursor: "pointer",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                        textDecoration: "none",
                        maxWidth: "100%",
                        boxSizing: "border-box"
                    }}
                >
                    NBA Playoff Bracket ↗
                </a>
                <PoolRulesCard
                    gameKey={GAME_KEY}
                    title={poolMetadata?.pool_title || "NBA Playoff Pool"}
                    rulesHtml={poolMetadata?.rules_html}
                    accentColor={poolMetadata?.accent_color || GOLD}
                    subtitle="Rules"
                />
            </div>
        </div>
    );
}
