const {baseConfig} = require('@virmator/spellcheck/configs/cspell.config.base.cjs');

module.exports = {
    ...baseConfig,
    ignorePaths: [
        ...baseConfig.ignorePaths,
        'art/**',
        'packages/game/www-static/generated/**',
    ],
    words: [
        ...baseConfig.words,
        'bellweather',
        'highcastle',
        'ravenhurst',
        'drinkware',
        'headwear',
        'scifi',
    ],
};
