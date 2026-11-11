import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Toaster, toast } from "react-hot-toast";
import useAuth from "../../hooks/useAuth";
import axios from "axios";
import PoolGatekeeper from "../../components/PoolGatekeeper";
import PoolCountdown from "../../components/CountdownDisplay";
import PoolRulesCard from "../../components/PoolRulesCard";
import PoolLoginPrompt from "../../components/PoolLoginPrompt";
import PoolHomeActions from "../../components/PoolHomeActions";
import usePoolMetadata from "../../hooks/usePoolMetadata";
import { isPoolStarted as getIsPoolStarted } from "../../utils/poolStatus";

const BLUE = "#009CDE";
const DARK_BLUE = "#002855";
const WHITE = "#FFFFFF";

export default function NcaabPickemAtsWeeklyHome() {
  const { user, loading: authLoading, token } = useAuth();
  const navigate = useNavigate();
  const poolMetadata = usePoolMetadata("ncaab_pickem_ats_weekly");
  const [poolData, setPoolData] = useState(null);
  const [currentWeek, setCurrentWeek] = useState(2);
  const [userEntries, setUserEntries] = useState({}); // Map of week -> entry object
  const [customEntryNames, setCustomEntryNames] = useState({}); // Map of week -> custom name string
  const [activeTabWeek, setActiveTabWeek] = useState(2); // Selected tab in the multi-week card
  const [dataLoaded, setDataLoaded] = useState(false);

  const activeToken = token || localStorage.getItem("token");

  const loadData = () => {
    axios.get("/api/settings/active-states")
      .then(res => {
        const pickemPool = res.data.find(p => p.game_key === "ncaab_pickem_ats_weekly");
        
        axios.get("/api/ncaab_pickem_ats_weekly/settings", {
          headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : {}
        }).then(settingsRes => {
          const activeWk = settingsRes.data.current_week || 2;
          setCurrentWeek(activeWk);
          setActiveTabWeek(activeWk);

          setPoolData({
            ...(pickemPool || {}),
            current_week: activeWk,
            games_api_path: pickemPool?.games_api_path || "/api/ncaab_regular_season_games"
          });
          setDataLoaded(true);

          if (activeToken) {
            fetchAllEntries([activeWk, activeWk + 1, activeWk + 2]);
          }
        }).catch(() => {
          setPoolData({
            ...(pickemPool || {}),
            current_week: 2,
            games_api_path: pickemPool?.games_api_path || "/api/ncaab_regular_season_games"
          });
          setDataLoaded(true);
          if (activeToken) {
            fetchAllEntries([2, 3, 4]);
          }
        });
      })
      .catch(err => {
        console.error("Failed to load pool data", err);
        setDataLoaded(true);
      });
  };

  const fetchAllEntries = async (weeksToFetch) => {
    const entriesMap = {};
    const namesMap = {};
    
    for (const wk of weeksToFetch) {
      try {
        const res = await axios.get(`/api/ncaab_pickem_ats_weekly/entries/me?week=${wk}`, {
          headers: { Authorization: `Bearer ${activeToken}` }
        });
        if (res.data.entry) {
          entriesMap[wk] = res.data.entry;
          namesMap[wk] = res.data.entry.entry_name || user?.name || "";
        }
      } catch (err) {
        console.error(`Failed to fetch entry for week ${wk}`, err);
      }
    }
    setUserEntries(entriesMap);
    setCustomEntryNames(namesMap);
  };

  useEffect(() => {
    loadData();
  }, [activeToken]);

  const isPoolStarted = getIsPoolStarted(poolData);

  const handleJoinWeek = async (targetWeek) => {
    if (!activeToken) {
      toast.error("Please log in or create an account to join a pool.");
      navigate("/login");
      return;
    }

    try {
      const entryNameInput = customEntryNames[targetWeek]?.trim() || user?.name || "Player";
      const res = await axios.post("/api/ncaab_pickem_ats_weekly/entries/create", {
        week: targetWeek,
        entry_name: entryNameInput
      }, {
        headers: { Authorization: `Bearer ${activeToken}` }
      });

      setUserEntries(prev => ({ ...prev, [targetWeek]: res.data.entry }));
      toast.success(`Successfully joined Week ${targetWeek} pool!`);
    } catch (err) {
      if (err.response?.status === 401) {
        toast.error("Session expired. Please log in again.");
      } else {
        toast.error(err.response?.data?.error || "Failed to join weekly pool");
      }
    }
  };

  const handleLeaveWeek = async (targetWeek) => {
    if (!activeToken) {
      toast.error("Please log in first.");
      navigate("/login");
      return;
    }

    try {
      await axios.post("/api/ncaab_pickem_ats_weekly/entries/leave", {
        week: targetWeek
      }, {
        headers: { Authorization: `Bearer ${activeToken}` }
      });

      setUserEntries(prev => {
        const updated = { ...prev };
        delete updated[targetWeek];
        return updated;
      });
      toast.success(`Successfully left Week ${targetWeek} pool.`);
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to leave weekly pool");
    }
  };

  if (authLoading) return null;

  // The 3 rolling weeks available for sign-up (Current + 2 upcoming)
  const availableWeeks = [currentWeek, currentWeek + 1, currentWeek + 2];
  const activeEntry = userEntries[activeTabWeek];

  return (
    <div style={{ width: "100%", maxWidth: "100vw", overflowX: "hidden", position: "relative" }}>
      <Toaster />

      {dataLoaded && poolData && poolData.game_key && (
        <PoolCountdown
          poolData={poolData}
          mode={isPoolStarted ? "active" : "pre-start"}
        />
      )}

      <div className="container" style={{ textAlign: "center", padding: "20px 16px", boxSizing: "border-box", maxWidth: "800px", margin: "0 auto" }}>

        {!activeToken && <PoolLoginPrompt accentColor={BLUE} />}

        {/* CUSTOM MULTI-WEEK REGISTRATION CARD */}
        <div style={{
          backgroundColor: DARK_BLUE,
          border: `2px solid ${BLUE}`,
          borderRadius: "12px",
          padding: "24px",
          color: WHITE,
          marginBottom: "24px",
          boxShadow: "0 8px 24px rgba(0,0,0,0.3)"
        }}>
          <h2 style={{ margin: "0 0 8px 0", fontSize: "24px" }}>🏀 NCAAB ATS Weekly Pick 'em</h2>
          <p style={{ color: "#A0AEC0", fontSize: "14px", marginBottom: "20px" }}>
            Pick 15 weekend games (Friday–Sunday) against the spread. Choose your weeks below to join or manage entries in advance!
          </p>

          {/* Week Selector Tabs */}
          <div style={{ display: "flex", justifyContent: "center", gap: "10px", marginBottom: "20px", flexWrap: "wrap" }}>
            {availableWeeks.map((wk) => {
              const isRegistered = !!userEntries[wk];
              const isCurrent = wk === currentWeek;
              const isActive = activeTabWeek === wk;

              return (
                <button
                  key={wk}
                  onClick={() => setActiveTabWeek(wk)}
                  style={{
                    padding: "10px 18px",
                    borderRadius: "8px",
                    border: isActive ? `2px solid ${WHITE}` : `1px solid ${BLUE}`,
                    backgroundColor: isActive ? BLUE : "transparent",
                    color: WHITE,
                    fontWeight: "700",
                    cursor: "pointer",
                    position: "relative",
                    transition: "all 0.2s"
                  }}
                >
                  Week {wk} {isCurrent ? "(Live)" : ""}
                  {isRegistered && (
                    <span style={{
                      position: "absolute",
                      top: "-6px",
                      right: "-6px",
                      background: "#48BB78",
                      color: WHITE,
                      borderRadius: "50%",
                      width: "18px",
                      height: "18px",
                      fontSize: "11px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center"
                    }}>✓</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Tab Panel Content */}
          <div style={{ backgroundColor: "rgba(0, 0, 0, 0.25)", padding: "20px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.1)" }}>
            <h3 style={{ margin: "0 0 12px 0", fontSize: "18px" }}>
              Week {activeTabWeek} Status: {activeEntry ? <span style={{ color: "#48BB78" }}>Registered ✓</span> : <span style={{ color: "#ECC94B" }}>Not Joined</span>}
            </h3>

            {activeEntry ? (
              <div>
                <p style={{ marginBottom: "12px", fontSize: "14px" }}>
                  Display Name: <strong>{activeEntry.entry_name}</strong>
                </p>
                <div style={{ display: "flex", justifyContent: "center", gap: "12px", flexWrap: "wrap" }}>
                  <button
                    onClick={() => navigate(`/ncaabpickemats/weekly/picks?week=${activeTabWeek}`)}
                    style={{
                      backgroundColor: BLUE,
                      color: WHITE,
                      border: "none",
                      padding: "10px 20px",
                      borderRadius: "6px",
                      fontWeight: "700",
                      cursor: "pointer"
                    }}
                  >
                    Make / View Week {activeTabWeek} Picks
                  </button>
                  <button
                    onClick={() => handleLeaveWeek(activeTabWeek)}
                    style={{
                      backgroundColor: "transparent",
                      color: "#FEB2B2",
                      border: "1px solid #FEB2B2",
                      padding: "10px 20px",
                      borderRadius: "6px",
                      fontWeight: "700",
                      cursor: "pointer"
                    }}
                  >
                    Leave Week {activeTabWeek} Pool
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div style={{ marginBottom: "14px" }}>
                  <label style={{ display: "block", fontSize: "13px", marginBottom: "6px", color: "#CBD5E0" }}>
                    Entry / Display Name:
                  </label>
                  <input
                    type="text"
                    value={customEntryNames[activeTabWeek] !== undefined ? customEntryNames[activeTabWeek] : (user?.name || "")}
                    onChange={(e) => setCustomEntryNames({ ...customEntryNames, [activeTabWeek]: e.target.value })}
                    placeholder="Enter display name"
                    style={{
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: "1px solid #4A5568",
                      backgroundColor: "#1A202C",
                      color: WHITE,
                      width: "100%",
                      maxWidth: "300px",
                      textAlign: "center"
                    }}
                  />
                </div>
                <button
                  onClick={() => handleJoinWeek(activeTabWeek)}
                  style={{
                    backgroundColor: "#48BB78",
                    color: WHITE,
                    border: "none",
                    padding: "12px 24px",
                    borderRadius: "6px",
                    fontWeight: "700",
                    fontSize: "15px",
                    cursor: "pointer",
                    textTransform: "uppercase"
                  }}
                >
                  Join Week {activeTabWeek} Pool
                </button>
              </div>
            )}
          </div>

          {/* Quick summary of what weeks they are registered for */}
          <div style={{ marginTop: "16px", fontSize: "13px", color: "#A0AEC0" }}>
            Your Active Enrollments: {Object.keys(userEntries).length > 0 ? (
              <span style={{ color: WHITE, fontWeight: "600" }}>
                Weeks {Object.keys(userEntries).sort((a, b) => a - b).join(", ")}
              </span>
            ) : (
              <span style={{ fontStyle: "italic" }}>None yet</span>
            )}
          </div>
        </div>

        {/* Action Gatekeeper if registered for the current active view */}
        {activeEntry && activeTabWeek === currentWeek && (
          <PoolGatekeeper user={user} gameKey="ncaab_pickem_ats_weekly">
            <PoolHomeActions gameKey="ncaab_pickem_ats_weekly" />
          </PoolGatekeeper>
        )}

        <PoolRulesCard
          title={poolMetadata?.pool_title || "NCAAB ATS Weekly Pick'em"}
          rulesHtml={poolMetadata?.rules_html}
          accentColor={poolMetadata?.accent_color || DARK_BLUE}
        />
      </div>

      <style>{`
        .btn-fb-secondary {
            padding: 14px 28px;
            background-color: transparent;
            color: ${BLUE};
            border: 2px solid ${BLUE};
            border-radius: 8px;
            font-size: 15px;
            font-weight: 700;
            cursor: pointer;
            text-transform: uppercase;
            transition: background-color 0.2s, color 0.2s;
        }
        .btn-fb-secondary:hover { background-color: ${BLUE}; color: white; }
        
        @media (max-width: 576px) {
            .btn-fb-secondary {
                width: 100% !important;
                text-align: center;
                padding: 12px 16px !important;
            }
        }
      `}</style>
    </div>
  );
}