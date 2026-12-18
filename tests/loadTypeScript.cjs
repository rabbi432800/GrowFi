const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function typescriptLoader(mocks = {}) {
  const loaded = new Map();
  function load(filename) {
    if (filename.endsWith('.json')) return require(filename);
    if (loaded.has(filename)) return loaded.get(filename).exports;
    const module = { exports: {} };
    loaded.set(filename, module);
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    function resolve(specifier) {
      if (Object.hasOwn(mocks, specifier)) return mocks[specifier];
      if (!specifier.startsWith('.')) return require(specifier);
      const root = path.resolve(path.dirname(filename), specifier);
      const source = [root, root + '.ts', root + '.tsx'].find((file) => fs.existsSync(file) && fs.statSync(file).isFile());
      if (!source) throw new Error(`Could not resolve ${specifier} from ${filename}`);
      return load(source);
    }
    new Function('require', 'module', 'exports', outputText)(resolve, module, module.exports);
    return module.exports;
  }
  return (filename) => load(path.resolve(__dirname, '..', filename));
}

module.exports = { typescriptLoader };
