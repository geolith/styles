const lintIgnored = [/\.config\.ts$/, /^dist\//];

export default {
  '*.{js,ts}': (files) => {
    const linted = files.filter((f) => !lintIgnored.some((p) => p.test(f)));
    return linted.length > 0
      ? [
          `vp lint --fix ${linted.join(' ')}`,
          `vp fmt --write ${files.join(' ')}`,
        ]
      : [`vp fmt --write ${files.join(' ')}`];
  },
  '*.{json,jsonc,md,yml,yaml,css}': (files) =>
    files.filter((f) => !f.endsWith('CHANGELOG.md')).length > 0
      ? `vp fmt --write ${files.filter((f) => !f.endsWith('CHANGELOG.md')).join(' ')}`
      : [],
};
