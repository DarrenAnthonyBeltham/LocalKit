import {
  formatBezier,
  roundTo,
  sanitizeAnimationName,
  sortStops,
  type AnimConfig,
  type KeyframeStop,
} from './types';

interface ActiveChannels {
  hasTranslateX: boolean;
  hasTranslateY: boolean;
  hasScale: boolean;
  hasRotate: boolean;
  hasSkewX: boolean;
  hasRotateY: boolean;
  hasBlur: boolean;
  hasOpacity: boolean;
}

function detectActiveChannels(stops: readonly KeyframeStop[]): ActiveChannels {
  return {
    hasTranslateX: stops.some((s) => s.translateX !== 0),
    hasTranslateY: stops.some((s) => s.translateY !== 0),
    hasScale: stops.some((s) => s.scale !== 1),
    hasRotate: stops.some((s) => s.rotate !== 0),
    hasSkewX: stops.some((s) => s.skewX !== 0),
    hasRotateY: stops.some((s) => s.rotateY !== 0),
    hasBlur: stops.some((s) => s.blur > 0),
    hasOpacity: stops.some((s) => s.opacity !== 1),
  };
}

export function buildTransformValue(stop: KeyframeStop, channels: ActiveChannels): string {
  const parts: string[] = [];
  if (channels.hasRotateY) {
    parts.push('perspective(600px)');
  }
  if (channels.hasTranslateX || channels.hasTranslateY) {
    parts.push(`translate(${stop.translateX}px, ${stop.translateY}px)`);
  }
  if (channels.hasScale) {
    parts.push(`scale(${roundTo(stop.scale, 2)})`);
  }
  if (channels.hasRotate) {
    parts.push(`rotate(${stop.rotate}deg)`);
  }
  if (channels.hasSkewX) {
    parts.push(`skewX(${stop.skewX}deg)`);
  }
  if (channels.hasRotateY) {
    parts.push(`rotateY(${stop.rotateY}deg)`);
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function buildStopDeclarations(
  stop: KeyframeStop,
  channels: ActiveChannels
): Array<{ prop: string; value: string }> {
  const declarations: Array<{ prop: string; value: string }> = [
    { prop: 'opacity', value: String(roundTo(stop.opacity, 2)) },
    { prop: 'transform', value: buildTransformValue(stop, channels) },
  ];

  if (channels.hasBlur) {
    declarations.push({ prop: 'filter', value: `blur(${roundTo(stop.blur, 1)}px)` });
  }

  return declarations;
}

export interface StopPreviewStyle {
  opacity: number;
  transform: string;
  filter?: string;
}

export function buildStopInlineStyle(
  stop: KeyframeStop,
  allStops: readonly KeyframeStop[]
): StopPreviewStyle {
  const channels = detectActiveChannels(allStops);
  const style: StopPreviewStyle = {
    opacity: roundTo(stop.opacity, 2),
    transform: buildTransformValue(stop, channels),
  };
  if (channels.hasBlur) {
    style.filter = `blur(${roundTo(stop.blur, 1)}px)`;
  }
  return style;
}

export function buildAnimationShorthand(cfg: AnimConfig, speedMultiplier = 1): string {
  const safeName = sanitizeAnimationName(cfg.name);
  const effectiveDuration = roundTo(Math.max(0.05, cfg.duration / speedMultiplier), 2);
  const parts: string[] = [safeName, `${effectiveDuration}s`, formatBezier(cfg.bezier)];
  if (cfg.delay > 0) {
    parts.push(`${roundTo(cfg.delay / speedMultiplier, 2)}s`);
  }
  if (cfg.iterations !== '1') {
    parts.push(cfg.iterations);
  }
  if (cfg.direction !== 'normal') {
    parts.push(cfg.direction);
  }
  if (cfg.fillMode !== 'none') {
    parts.push(cfg.fillMode);
  }
  return parts.join(' ');
}

export function buildKeyframesCss(cfg: AnimConfig): string {
  const safeName = sanitizeAnimationName(cfg.name);
  const sorted = sortStops(cfg.stops);
  const channels = detectActiveChannels(sorted);

  const stopBlocks = sorted
    .map((stop) => {
      const decls = buildStopDeclarations(stop, channels)
        .map(({ prop, value }) => `    ${prop}: ${value};`)
        .join('\n');
      return `  ${stop.percent}% {\n${decls}\n  }`;
    })
    .join('\n');

  return `@keyframes ${safeName} {\n${stopBlocks}\n}`;
}

function buildReducedMotionCssBlock(safeName: string): string {
  return `\n\n@media (prefers-reduced-motion: reduce) {\n  .animate-${safeName} {\n    animation: none;\n  }\n}`;
}

export function buildRawCss(cfg: AnimConfig, reducedMotion = false): string {
  const safeName = sanitizeAnimationName(cfg.name);
  const keyframesBlock = buildKeyframesCss(cfg);
  const shorthand = buildAnimationShorthand(cfg, 1);
  const base = `${keyframesBlock}\n\n.animate-${safeName} {\n  animation: ${shorthand};\n}`;
  return reducedMotion ? `${base}${buildReducedMotionCssBlock(safeName)}` : base;
}

export function buildTailwindV3(cfg: AnimConfig, reducedMotion = false): string {
  const safeName = sanitizeAnimationName(cfg.name);
  const sorted = sortStops(cfg.stops);
  const channels = detectActiveChannels(sorted);
  const shorthand = buildAnimationShorthand(cfg, 1);

  const stopsEntries = sorted
    .map((stop) => {
      const props = buildStopDeclarations(stop, channels)
        .map(({ prop, value }) => `            ${prop}: '${value}',`)
        .join('\n');
      return `          '${stop.percent}%': {\n${props}\n          },`;
    })
    .join('\n');

  if (!reducedMotion) {
    return `module.exports = {\n  theme: {\n    extend: {\n      keyframes: {\n        '${safeName}': {\n${stopsEntries}\n        },\n      },\n      animation: {\n        '${safeName}': '${shorthand}',\n      },\n    },\n  },\n};`;
  }

  return `module.exports = {\n  theme: {\n    extend: {\n      keyframes: {\n        '${safeName}': {\n${stopsEntries}\n        },\n      },\n      animation: {\n        '${safeName}': '${shorthand}',\n      },\n    },\n  },\n  plugins: [\n    function ({ addUtilities }) {\n      addUtilities({\n        '@media (prefers-reduced-motion: reduce)': {\n          '.animate-${safeName}': {\n            animation: 'none',\n          },\n        },\n      });\n    },\n  ],\n};`;
}

export function buildTailwindV4(cfg: AnimConfig, reducedMotion = false): string {
  const safeName = sanitizeAnimationName(cfg.name);
  const keyframesBlock = buildKeyframesCss(cfg);
  const shorthand = buildAnimationShorthand(cfg, 1);
  const indentedKeyframes = keyframesBlock.replace(/\n/g, '\n  ');
  const themeBlock = `@theme {\n  --animate-${safeName}: ${shorthand};\n\n  ${indentedKeyframes}\n}`;

  return reducedMotion ? `${themeBlock}${buildReducedMotionCssBlock(safeName)}` : themeBlock;
}

function formatNumberArray(values: number[]): string {
  return `[${values.join(', ')}]`;
}

function formatStringArray(values: string[]): string {
  return `[${values.map((v) => `'${v}'`).join(', ')}]`;
}

function toPascalComponentName(safeName: string): string {
  const joined = safeName
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
  return joined ? `${joined}Motion` : 'AnimatedElement';
}

export function buildFramerMotion(cfg: AnimConfig, reducedMotion = false): string {
  const safeName = sanitizeAnimationName(cfg.name);
  const componentName = toPascalComponentName(safeName);
  const sorted = sortStops(cfg.stops);
  const channels = detectActiveChannels(sorted);

  const animateLines: string[] = [];
  if (channels.hasTranslateX) {
    animateLines.push(`x: ${formatNumberArray(sorted.map((s) => s.translateX))},`);
  }
  if (channels.hasTranslateY) {
    animateLines.push(`y: ${formatNumberArray(sorted.map((s) => s.translateY))},`);
  }
  if (channels.hasScale) {
    animateLines.push(`scale: ${formatNumberArray(sorted.map((s) => roundTo(s.scale, 2)))},`);
  }
  if (channels.hasRotate) {
    animateLines.push(`rotate: ${formatNumberArray(sorted.map((s) => s.rotate))},`);
  }
  if (channels.hasSkewX) {
    animateLines.push(`skewX: ${formatNumberArray(sorted.map((s) => s.skewX))},`);
  }
  if (channels.hasRotateY) {
    animateLines.push(`rotateY: ${formatNumberArray(sorted.map((s) => s.rotateY))},`);
  }
  if (channels.hasOpacity || animateLines.length === 0) {
    animateLines.push(`opacity: ${formatNumberArray(sorted.map((s) => roundTo(s.opacity, 2)))},`);
  }
  if (channels.hasBlur) {
    animateLines.push(
      `filter: ${formatStringArray(sorted.map((s) => `blur(${roundTo(s.blur, 1)}px)`))},`
    );
  }

  const times = sorted.map((s) => roundTo(s.percent / 100, 2));
  const ease = cfg.bezier.map((n) => roundTo(n, 2));

  const transitionLines: string[] = [
    `duration: ${roundTo(cfg.duration, 2)},`,
    `times: ${formatNumberArray(times)},`,
    `ease: ${formatNumberArray(ease)},`,
  ];

  if (cfg.delay > 0) {
    transitionLines.push(`delay: ${roundTo(cfg.delay, 2)},`);
  }
  if (cfg.iterations === 'infinite') {
    transitionLines.push('repeat: Infinity,');
  } else if (cfg.iterations !== '1') {
    transitionLines.push(`repeat: ${Math.max(0, Number(cfg.iterations) - 1)},`);
  }
  if (cfg.direction === 'alternate' || cfg.direction === 'alternate-reverse') {
    transitionLines.push("repeatType: 'reverse',");
  }

  if (reducedMotion) {
    const animateBody = animateLines.map((line) => `              ${line}`).join('\n');
    const transitionBody = transitionLines.map((line) => `              ${line}`).join('\n');

    return `import { motion, useReducedMotion } from 'framer-motion';

export function ${componentName}({ children }: { children: React.ReactNode }) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      animate={
        shouldReduceMotion
          ? { opacity: 1 }
          : {
${animateBody}
            }
      }
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : {
${transitionBody}
            }
      }
    >
      {children}
    </motion.div>
  );
}`;
  }

  const animateBody = animateLines.map((line) => `        ${line}`).join('\n');
  const transitionBody = transitionLines.map((line) => `        ${line}`).join('\n');

  return `import { motion } from 'framer-motion';

export function ${componentName}({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      animate={{
${animateBody}
      }}
      transition={{
${transitionBody}
      }}
    >
      {children}
    </motion.div>
  );
}`;
}
