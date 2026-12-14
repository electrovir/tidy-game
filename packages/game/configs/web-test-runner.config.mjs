import {defineConfig} from '@virmator/test/configs/web-test-runner.config.base.mjs';
import {convertDuration} from 'date-vir';
import {build} from 'esbuild';
import {dirname} from 'path';
import {fileURLToPath, pathToFileURL} from 'url';

const browserBundledDependencies = [
    'pixi.js',
];

const baseConfig = defineConfig({
    coveragePercent: 100,
    packageRootDirPath: dirname(dirname(fileURLToPath(import.meta.url))),
    extraScreenshotOptions: {},
});

/** @type {import('@web/test-runner').TestRunnerConfig} */
const webTestRunnerConfig = {
    ...baseConfig,
    /**
     * Every `tidy-play` render generates its level by simulating many plays, which outlasts the
     * default limit on GitHub's runners.
     */
    testsFinishTimeout: convertDuration(
        {
            minutes: 10,
        },
        {
            milliseconds: true,
        },
    ).milliseconds,
    plugins: [
        {
            name: 'browser-bundled-dependencies',
            /**
             * `pixi.js` imports CommonJS packages (such as `eventemitter3`), which browsers can't
             * load as modules, so tests get it bundled to ESM.
             */
            resolveImport({source}) {
                return browserBundledDependencies.includes(source)
                    ? `/__bundled__/${source}.js`
                    : undefined;
            },
            async serve({path}) {
                const name = path.match(/^\/__bundled__\/(.+)\.js$/)?.[1];

                if (!name) {
                    return undefined;
                }

                const result = await build({
                    bundle: true,
                    stdin: {
                        contents: `export * from '${name}';`,
                        resolveDir: import.meta.dirname,
                    },
                    format: 'esm',
                    write: false,
                });

                return {
                    body: result.outputFiles[0].text,
                    type: 'js',
                };
            },
        },
        ...baseConfig.plugins,
    ],
};

export default webTestRunnerConfig;

/** Log the full config if this file file is run directly as a script, for debugging. */
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    console.info(JSON.stringify(webTestRunnerConfig, null, 4));
}
