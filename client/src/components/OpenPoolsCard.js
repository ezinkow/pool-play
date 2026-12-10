import React, { useState, useEffect } from "react";
import axios from "axios";
import PoolCountdown from "./PoolCountdown";
import PoolEmoji from "./PoolEmoji";

export default function OpenPoolsCard({ isDarkMode = true }) {
    const [pools, setPools] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isExpanded, setIsExpanded] = useState(true);

    useEffect(() => {
        axios.get("/api/settings/active-states")
            .then(async res => {
                const gameSettings = res.data || [];
                const activePools = gameSettings.filter(pool => {
                    const isActive = pool.is_active === true || pool.is_active === 1 || pool.is_active === "true";
                    return isActive;
                });

                const openPoolsPromises = activePools.map(async pool => {
                    try {
                        const statusRes = await axios.get(`/api/settings/pool-started?game_key=${pool.game_key}`);
                        if (statusRes.data && statusRes.data.started === false) {
                            return pool;
                        }
                    } catch (err) {
                        console.error(`Failed to check start status for ${pool.game_key}:`, err);
                    }
                    return null;
                });

                const results = await Promise.all(openPoolsPromises);
                const validPools = results.filter(Boolean);

                // Sort pools by next game up (earliest lock_date or open_date first)
                validPools.sort((a, b) => {
                    const dateA = new Date(a.lock_date || a.open_date || 0);
                    const dateB = new Date(b.lock_date || b.open_date || 0);
                    return dateA - dateB;
                });

                setPools(validPools);
            })
            .catch(err => {
                console.error("Failed to fetch pool settings for card", err);
            })
            .finally(() => {
                setLoading(false);
            });
    }, []);

    const displayedPools = pools.slice(0, 3);
    const additionalPoolCount = pools.length - displayedPools.length;

    return (
        <section className={`open-pools-card${isDarkMode ? " open-pools-card--dark" : " open-pools-card--light"}`}>
            <button
                type="button"
                className="open-pools-card-toggle"
                onClick={() => setIsExpanded(!isExpanded)}
                aria-expanded={isExpanded}
            >
                <h3 className="open-pools-card-title">
                    <span>⚡</span> Open Pools
                </h3>
                <span className={`open-pools-card-chevron${isExpanded ? " open-pools-card-chevron--expanded" : ""}`}>▼</span>
            </button>

            <div className={`open-pools-card-content${isExpanded ? " open-pools-card-content--expanded" : ""}`}>
                {loading ? (
                    <div className="open-pools-card-message">
                        Checking open pools...
                    </div>
                ) : pools.length === 0 ? (
                    <div className="open-pools-card-message">
                        No pools currently accepting entries.
                    </div>
                ) : (
                    <div className="open-pools-card-list">
                        {displayedPools.map(pool => {
                            const poolRoute = pool.url_path ? `#${pool.url_path}` : `#/${pool.game_key}`;
                            const poolLabel = pool.title || pool.game_label || pool.game_key;
                            const isWeekly = pool.weekly === true || pool.weekly === 1 || pool.weekly === "true";
                            return (
                                <a
                                    key={pool.game_key}
                                    href={poolRoute}
                                    className="open-pools-card-pool"
                                >
                                    {/* Left: Title & Sign Up */}
                                    <div className="open-pools-card-pool-copy" style={{ minWidth: 0, flex: 1, paddingRight: 8 }}>
                                        <div className="open-pools-card-pool-title" style={{ display: "flex", alignItems: "center", minWidth: 0, flexWrap: "wrap", gap: "4px 6px" }}>
                                            <PoolEmoji gameKey={pool.game_key} className="open-pools-card-pool-icon" style={{ flexShrink: 0 }} />
                                            <span className="open-pools-card-pool-name" style={{
                                                whiteSpace: "normal",
                                                wordBreak: "break-word",
                                                overflow: "visible",
                                                textOverflow: "clip",
                                                flex: "1 1 auto",
                                                minWidth: 0
                                            }}>
                                                {poolLabel}
                                            </span>
                                            {isWeekly && (
                                                <span style={{
                                                    fontSize: "9px",
                                                    backgroundColor: "#0284c7",
                                                    color: "#ffffff",
                                                    padding: "1px 5px",
                                                    borderRadius: "4px",
                                                    fontWeight: 700,
                                                    letterSpacing: "0.5px",
                                                    textTransform: "uppercase",
                                                    flexShrink: 0,
                                                    whiteSpace: "nowrap"
                                                }}>
                                                    Weekly
                                                </span>
                                            )}
                                        </div>
                                        <span className="open-pools-card-signup">Sign Up {pool.credits ? `(${pool.credits})` : ""} ➡️ </span>
                                    </div>

                                    {/* Right: Integrated Countdown Clock */}
                                    <div className="open-pools-card-countdown" style={{ flexShrink: 0 }}>
                                        <PoolCountdown poolData={pool} mode="upcoming" isDarkMode={isDarkMode} compact={true} daysAndHoursOnly={true} />
                                    </div>
                                </a>
                            );
                        })}

                        <a
                            href="#/"
                            className="open-pools-card-all"
                        >
                            <span>🏆 View All Pools{additionalPoolCount > 0 ? ` (+${additionalPoolCount} more)` : ""}</span>
                            <span className="open-pools-card-all-action">View →</span>
                        </a>
                    </div>
                )}
            </div>
        </section>
    );
}