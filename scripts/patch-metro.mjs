import fs from 'node:fs';
import path from 'node:path';

// 1. Patch @expo/metro-file-map for OneDrive reparse points
const fileMapIndex = path.resolve('node_modules/@expo/metro-file-map/build/index.js');
if (fs.existsSync(fileMapIndex)) {
  let content = fs.readFileSync(fileMapIndex, 'utf8');

  if (!content.includes('Windows OneDrive cloud files reparse points')) {
    const target = `            return _fs().promises.readlink(this.#pathUtils.normalToAbsolute(normalPath)).then((symlinkTarget)=>{
                fileMetadata[_constants.default.VISITED] = 1;
                fileMetadata[_constants.default.SYMLINK] = (0, _normalizePathSeparatorsToPosix.default)(this.#pathUtils.resolveSymlinkToNormal(normalPath, symlinkTarget));
            });`;

    const replacement = `            return _fs().promises.readlink(this.#pathUtils.normalToAbsolute(normalPath)).then((symlinkTarget)=>{
                fileMetadata[_constants.default.VISITED] = 1;
                fileMetadata[_constants.default.SYMLINK] = (0, _normalizePathSeparatorsToPosix.default)(this.#pathUtils.resolveSymlinkToNormal(normalPath, symlinkTarget));
            }).catch((error) => {
                if (error.code === 'EINVAL' || error.code === 'UNKNOWN') {
                    // Windows OneDrive cloud files reparse points are not real symlinks.
                    fileMetadata[_constants.default.SYMLINK] = 0;
                    return;
                }
                throw error;
            });`;

    if (content.includes(target)) {
      content = content.replace(target, replacement);
    }
  }

  const errorCheckTarget = `            if ([
                'ENOENT',
                'EACCESS'
            ].includes(error.code ?? '')) {`;

  const errorCheckReplacement = `            if ([
                'ENOENT',
                'EACCESS',
                'EINVAL',
                'UNKNOWN'
            ].includes(error.code ?? '')) {`;

  if (content.includes(errorCheckTarget)) {
    content = content.replace(errorCheckTarget, errorCheckReplacement);
  }

  fs.writeFileSync(fileMapIndex, content, 'utf8');
}

// 2. Patch react-native-svg WebShape — replace unstable_createElement with
//    React.createElement. The former runs SVG props through react-native-web's
//    createDOMProps which mangles SVG-specific attributes and causes render
//    errors that try/catch cannot intercept (they happen during React's render
//    cycle, not at element-creation time).
function patchWebShape(filePath, searchPatterns, replacementCall) {
  if (!fs.existsSync(filePath)) return;
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.includes('safePrepared')) return; // already patched with prop sanitization
  for (const pattern of searchPatterns) {
    if (content.includes(pattern)) {
      content = content.replace(pattern, replacementCall);
      fs.writeFileSync(filePath, content, 'utf8');
      return;
    }
  }
}

const buildSafePreparedBlock = (createElementExpr) => `const safePrepared = { ...prepared };
    if (safePrepared.testID != null && !safePrepared['data-testid']) {
      safePrepared['data-testid'] = safePrepared.testID;
    }
    if (safePrepared.accessibilityLabel != null && !safePrepared['aria-label']) {
      safePrepared['aria-label'] = safePrepared.accessibilityLabel;
    }
    delete safePrepared.testID;
    delete safePrepared.accessible;
    delete safePrepared.accessibilityLabel;
    delete safePrepared.accessibilityRole;
    delete safePrepared.accessibilityState;
    delete safePrepared.accessibilityHint;
    delete safePrepared.accessibilityElementsHidden;
    delete safePrepared.importantForAccessibility;
    delete safePrepared.collapsable;
    if (Array.isArray(safePrepared.style)) {
      safePrepared.style = Object.assign({}, ...safePrepared.style.flat(Infinity).filter(Boolean));
    }
    return ${createElementExpr}(this.tag, safePrepared);`;

patchWebShape(
  path.resolve('node_modules/react-native-svg/lib/module/web/WebShape.js'),
  ['return React.createElement(this.tag, prepared);', 'return createElement(this.tag, prepared);'],
  buildSafePreparedBlock('React.createElement')
);

patchWebShape(
  path.resolve('node_modules/react-native-svg/lib/commonjs/web/WebShape.js'),
  [
    'return _react.default.createElement(this.tag, prepared);',
    'return (0, _reactNative.unstable_createElement)(this.tag, prepared);',
  ],
  buildSafePreparedBlock('_react.default.createElement')
);
