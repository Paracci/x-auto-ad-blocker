/* Public X embed request parameters. No account credentials are required. */
(function (root) {
    'use strict';

    function syndicationURL(statusId) {
        if (typeof statusId !== 'string' || !/^\d{1,30}$/.test(statusId)) return null;
        // X's embed widget derives this value from the status ID.
        const token = ((Number(statusId) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
        const url = new URL('https://cdn.syndication.twimg.com/tweet-result');
        url.searchParams.set('id', statusId);
        url.searchParams.set('lang', 'en');
        url.searchParams.set('token', token);
        return url.href;
    }

    if (typeof module !== 'undefined' && module.exports) module.exports = { syndicationURL };
    else root.XSyndication = { syndicationURL };
})(globalThis);
