
import React, {
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import "../../../styles/product/ProductVideo.css";

const ProductVideo = ({
    video,
    productName = "Product Video",
}) => {
    const videoRef = useRef(null);

    const [isPlaying, setIsPlaying] = useState(false);
    const [isMuted, setIsMuted] = useState(false);
    const [showControls, setShowControls] = useState(true);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [activeVideo, setActiveVideo] = useState(0);

    /* =====================================================
       NORMALIZE VIDEO DATA
    ===================================================== */

    const videos = useMemo(() => {
        if (!video) {
            return [];
        }

        // Multiple videos
        if (Array.isArray(video)) {
            return video.filter(
                (item) =>
                    item &&
                    typeof item === "object" &&
                    item.url
            );
        }

        // Single video object
        if (
            typeof video === "object" &&
            video.url
        ) {
            return [video];
        }

        // Optional support for simple string URL
        if (typeof video === "string") {
            return [
                {
                    url: video,
                    thumbnail: "",
                    title: `${productName} Video`,
                },
            ];
        }

        return [];
    }, [video, productName]);

    /* =====================================================
       SAFE ACTIVE VIDEO INDEX
    ===================================================== */

    const safeActiveVideo =
        activeVideo >= 0 &&
        activeVideo < videos.length
            ? activeVideo
            : 0;

    const currentVideo =
        videos[safeActiveVideo] || null;

    /* =====================================================
       RESET ACTIVE VIDEO IF VIDEO LIST CHANGES
    ===================================================== */

    useEffect(() => {
        if (videos.length === 0) {
            setActiveVideo(0);
            setIsPlaying(false);
            setCurrentTime(0);
            setDuration(0);
            return;
        }

        if (activeVideo >= videos.length) {
            setActiveVideo(0);
        }
    }, [videos, activeVideo]);

    /* =====================================================
       RESET PLAYER WHEN ACTIVE VIDEO CHANGES
    ===================================================== */

    useEffect(() => {
        setIsPlaying(false);
        setCurrentTime(0);
        setDuration(0);
        setIsMuted(false);

        if (videoRef.current) {
            videoRef.current.pause();
            videoRef.current.currentTime = 0;
            videoRef.current.muted = false;
        }
    }, [safeActiveVideo, currentVideo?.url]);

    /* =====================================================
       PLAY / PAUSE
    ===================================================== */

    const handlePlayPause = async () => {
        if (!videoRef.current) {
            return;
        }

        try {
            if (videoRef.current.paused) {
                await videoRef.current.play();
            } else {
                videoRef.current.pause();
            }
        } catch (error) {
            console.error(
                "Video playback error:",
                error
            );
        }
    };

    /* =====================================================
       VIDEO EVENTS
    ===================================================== */

    const handlePlay = () => {
        setIsPlaying(true);
        setShowControls(true);
    };

    const handlePause = () => {
        setIsPlaying(false);
        setShowControls(true);
    };

    const handleEnded = () => {
        setIsPlaying(false);
        setShowControls(true);
    };

    const handleLoadedMetadata = () => {
        if (!videoRef.current) {
            return;
        }

        const videoDuration =
            videoRef.current.duration;

        setDuration(
            Number.isFinite(videoDuration)
                ? videoDuration
                : 0
        );
    };

    const handleTimeUpdate = () => {
        if (!videoRef.current) {
            return;
        }

        setCurrentTime(
            videoRef.current.currentTime || 0
        );
    };

    /* =====================================================
       MUTE / UNMUTE
    ===================================================== */

    const handleMute = () => {
        if (!videoRef.current) {
            return;
        }

        const newMuted =
            !videoRef.current.muted;

        videoRef.current.muted = newMuted;

        setIsMuted(newMuted);
    };

    /* =====================================================
       FULLSCREEN
    ===================================================== */

    const handleFullscreen = async () => {
        if (!videoRef.current) {
            return;
        }

        try {
            if (document.fullscreenElement) {
                await document.exitFullscreen();
                return;
            }

            if (
                videoRef.current.requestFullscreen
            ) {
                await videoRef.current.requestFullscreen();
            }
        } catch (error) {
            console.error(
                "Fullscreen error:",
                error
            );
        }
    };

    /* =====================================================
       VIDEO SELECTOR
    ===================================================== */

    const handleVideoChange = (index) => {
        if (index === safeActiveVideo) {
            return;
        }

        if (videoRef.current) {
            videoRef.current.pause();
        }

        setActiveVideo(index);
        setIsPlaying(false);
        setCurrentTime(0);
        setDuration(0);
        setShowControls(true);
    };

    /* =====================================================
       MOUSE CONTROLS
    ===================================================== */

    const handleMouseEnter = () => {
        setShowControls(true);
    };

    const handleMouseLeave = () => {
        if (isPlaying) {
            setShowControls(false);
        }
    };

    /* =====================================================
       PROGRESS
    ===================================================== */

    const handleProgressChange = (event) => {
        const newTime = Number(
            event.target.value
        );

        if (!videoRef.current) {
            return;
        }

        videoRef.current.currentTime =
            newTime;

        setCurrentTime(newTime);
    };

    /* =====================================================
       FORMAT TIME
    ===================================================== */

    const formatTime = (time) => {
        if (!Number.isFinite(time)) {
            return "0:00";
        }

        const minutes = Math.floor(
            time / 60
        );

        const seconds = Math.floor(
            time % 60
        );

        return `${minutes}:${seconds
            .toString()
            .padStart(2, "0")}`;
    };

    /* =====================================================
       NO VIDEO
       IMPORTANT:
       This comes AFTER all hooks.
    ===================================================== */

    if (videos.length === 0 || !currentVideo) {
        return null;
    }

    /* =====================================================
       RENDER
    ===================================================== */

    return (
        <section
            className="product-video-section"
            aria-label={`${productName} videos`}
        >
            {/* =================================================
                HEADER
            ================================================= */}

            <div className="product-video-header">
                <div>
                    <span className="product-video-label">
                        PRODUCT VIDEO
                    </span>

                    <h3 className="product-video-title">
                        {currentVideo.title ||
                            `${productName} Video`}
                    </h3>
                </div>

                {videos.length > 1 && (
                    <span className="product-video-count">
                        {safeActiveVideo + 1} /{" "}
                        {videos.length}
                    </span>
                )}
            </div>

            {/* =================================================
                VIDEO CONTAINER
            ================================================= */}

            <div
                className={`product-video-container ${
                    isPlaying
                        ? "playing"
                        : "paused"
                }`}
                onMouseEnter={
                    handleMouseEnter
                }
                onMouseLeave={
                    handleMouseLeave
                }
            >
                <video
                    key={currentVideo.url}
                    ref={videoRef}
                    className="product-video-player"
                    poster={
                        currentVideo.thumbnail ||
                        ""
                    }
                    preload="metadata"
                    playsInline
                    onPlay={handlePlay}
                    onPause={handlePause}
                    onEnded={handleEnded}
                    onLoadedMetadata={
                        handleLoadedMetadata
                    }
                    onTimeUpdate={
                        handleTimeUpdate
                    }
                    aria-label={
                        currentVideo.title ||
                        productName
                    }
                >
                    <source
                        src={currentVideo.url}
                        type="video/mp4"
                    />

                    Your browser does not support
                    HTML5 video.
                </video>

                {/* =================================================
                    CENTER PLAY BUTTON
                ================================================= */}

                {!isPlaying && (
                    <button
                        type="button"
                        className="product-video-play-button"
                        onClick={
                            handlePlayPause
                        }
                        aria-label="Play product video"
                    >
                        ▶
                    </button>
                )}

                {/* =================================================
                    VIDEO CONTROLS
                ================================================= */}

                {showControls && (
                    <div className="product-video-controls">
                        {/* PLAY / PAUSE */}

                        <button
                            type="button"
                            onClick={
                                handlePlayPause
                            }
                            aria-label={
                                isPlaying
                                    ? "Pause video"
                                    : "Play video"
                            }
                        >
                            {isPlaying
                                ? "❚❚"
                                : "▶"}
                        </button>

                        {/* CURRENT TIME */}

                        <span className="product-video-time">
                            {formatTime(
                                currentTime
                            )}
                        </span>

                        {/* PROGRESS */}

                        <input
                            type="range"
                            className="product-video-progress"
                            min="0"
                            max={
                                duration || 0
                            }
                            step="0.1"
                            value={
                                Math.min(
                                    currentTime,
                                    duration || 0
                                )
                            }
                            onChange={
                                handleProgressChange
                            }
                            aria-label="Video progress"
                        />

                        {/* TOTAL TIME */}

                        <span className="product-video-time">
                            {formatTime(duration)}
                        </span>

                        {/* MUTE */}

                        <button
                            type="button"
                            onClick={handleMute}
                            aria-label={
                                isMuted
                                    ? "Unmute video"
                                    : "Mute video"
                            }
                        >
                            {isMuted
                                ? "🔇"
                                : "🔊"}
                        </button>

                        {/* FULLSCREEN */}

                        <button
                            type="button"
                            onClick={
                                handleFullscreen
                            }
                            aria-label="Fullscreen"
                        >
                            ⛶
                        </button>
                    </div>
                )}
            </div>

            {/* =================================================
                MULTIPLE VIDEO SELECTOR
            ================================================= */}

            {videos.length > 1 && (
                <div className="product-video-list">
                    {videos.map(
                        (item, index) => (
                            <button
                                key={`${item.url}-${index}`}
                                type="button"
                                className={`product-video-item ${
                                    safeActiveVideo ===
                                    index
                                        ? "active"
                                        : ""
                                }`}
                                onClick={() =>
                                    handleVideoChange(
                                        index
                                    )
                                }
                            >
                                <div className="product-video-thumbnail">
                                    {item.thumbnail ? (
                                        <img
                                            src={
                                                item.thumbnail
                                            }
                                            alt={
                                                item.title ||
                                                `Video ${
                                                    index +
                                                    1
                                                }`
                                            }
                                        />
                                    ) : (
                                        <div className="product-video-thumbnail-placeholder">
                                            ▶
                                        </div>
                                    )}

                                    <span className="product-video-thumbnail-play">
                                        ▶
                                    </span>
                                </div>

                                <span>
                                    {item.title ||
                                        `Video ${
                                            index +
                                            1
                                        }`}
                                </span>
                            </button>
                        )
                    )}
                </div>
            )}
        </section>
    );
};

export default ProductVideo;

