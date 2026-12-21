/* Resolve video sources from the visible X player only when export requests them. */
(function (root) {
    'use strict';
    function describe(video) {
        if (!video) return null;
        const direct = [video.currentSrc, video.src, ...[...video.querySelectorAll('source[src]')].map(s => s.src)]
            .map(XStudioMedia.videoURL).find(Boolean);
        const urls = [...new Set([direct, ...XVideoSources.sourcesForVideo(video)].filter(Boolean))];
        const url = urls[0] || null;
        return { type: url?.includes('/tweet_video/') ? 'gif' : 'video', url, ...(urls.length ? { urls } : {}),
            poster: XPostModel.mediaURL(video.poster), width: video.videoWidth || 0, height: video.videoHeight || 0 };
    }

    function playerVideo(player) { return player?.matches('video') ? player : player?.querySelector('video'); }
    function isPlayButton(button) {
        return /^(?:play|oynat|reproducir|abspielen|lire|riproduci|再生|재생|播放|воспроизвести)$/i.test(button?.getAttribute('aria-label') || '');
    }
    function describePlayer(player) {
        const video = playerVideo(player);
        return video ? describe(video) : { type: 'video', url: null,
            poster: XPostModel.mediaURL(player?.querySelector('img[src*="pbs.twimg.com/"]')?.src), width: 0, height: 0 };
    }

    async function prepare(getPlayer, timeout = 6500) {
        const player = getPlayer(), initial = describePlayer(player);
        if (!player || initial.url) return initial;
        const states = new Map(), initialVideo = playerVideo(player);
        let playFailed = false, clickedPlay = false;
        function mute(video) {
            if (!video || states.has(video) || (video === initialVideo && !video.paused)) return;
            states.set(video, { muted: video.muted, time: video.currentTime });
            video.muted = true;
        }
        function clickPlay(root) {
            if (!root || clickedPlay) return;
            const play = [...root.querySelectorAll('button[aria-label]')].find(isPlayButton);
            if (play) { clickedPlay = true; play.click(); }
        }
        const onPlay = event => {
            if (event.target?.tagName === 'VIDEO' && getPlayer()?.contains(event.target)) mute(event.target);
        };
        document.addEventListener('play', onPlay, true);
        const observer = new MutationObserver(() => mute(playerVideo(getPlayer())));
        observer.observe(player, { childList: true, subtree: true });
        try {
            const video = playerVideo(player);
            mute(video);
            if (video?.paused && (video.currentSrc || video.src)) {
                void video.play().catch(() => { playFailed = true; });
            } else if (!video || !video.currentSrc && !video.src) {
                clickPlay(player);
            }
            const end = Date.now() + timeout;
            while (Date.now() < end) {
                const current = playerVideo(getPlayer());
                mute(current);
                if (playFailed && current?.paused) clickPlay(getPlayer());
                const media = describe(current);
                if (media?.url) return media;
                await new Promise(resolve => setTimeout(resolve, 150));
            }
            return describePlayer(getPlayer()) || initial;
        } finally {
            observer.disconnect();
            document.removeEventListener('play', onPlay, true);
            for (const [video, state] of states) {
                video.pause();
                try { if (Number.isFinite(state.time)) video.currentTime = state.time; } catch (_) { }
                video.muted = state.muted;
            }
        }
    }
    root.XStudioPlayer = { describe, describePlayer, prepare, isPlayButton };
})(globalThis);
