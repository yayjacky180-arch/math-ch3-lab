/**
 * math-engine.js
 * 安全数学表达式解析器 + 高精度数值微分、曲率与密切圆计算 + 拉格朗日中值定理数值求解引擎
 * 零外部依赖，纯原生 JavaScript
 */
(function (global) {
  "use strict";

  const CONSTANTS = {
    pi: Math.PI,
    PI: Math.PI,
    e: Math.E,
    E: Math.E,
  };

  const FUNCTIONS = {
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    asin: Math.asin,
    acos: Math.acos,
    atan: Math.atan,
    sinh: Math.sinh,
    cosh: Math.cosh,
    tanh: Math.tanh,
    exp: Math.exp,
    ln: Math.log,
    log: Math.log,
    log10: Math.log10,
    sqrt: Math.sqrt,
    cbrt: Math.cbrt,
    abs: Math.abs,
    sign: Math.sign,
    floor: Math.floor,
    ceil: Math.ceil,
    step: (u) => (u >= 0 ? 1 : 0),
  };

  function safePow(base, exp) {
    if (!Number.isFinite(base) || !Number.isFinite(exp)) return NaN;
    if (base >= 0) return Math.pow(base, exp);
    if (Number.isInteger(exp)) return Math.pow(base, exp);
    // 支持负数的奇次分母实数幂，如 x^(1/3), x^(2/3)
    for (let den = 3; den <= 15; den += 2) {
      const num = Math.round(exp * den);
      if (Math.abs(exp - num / den) < 1e-6) {
        const mag = Math.pow(Math.abs(base), num / den);
        return num % 2 === 0 ? mag : -mag;
      }
    }
    return NaN;
  }

  function tokenize(expr) {
    const tokens = [];
    const s = String(expr || "").trim();
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }
      if (/[0-9.]/.test(ch)) {
        let j = i;
        let dotCount = 0;
        while (j < s.length && /[0-9.]/.test(s[j])) {
          if (s[j] === ".") dotCount++;
          j++;
        }
        if (dotCount > 1) throw new Error("数字格式有误");
        // 科学计数法 e.g. 1e-3
        if (j < s.length && (s[j] === "e" || s[j] === "E")) {
          const next = s[j + 1];
          if (/[0-9+-]/.test(next || "")) {
            j++;
            if (s[j] === "+" || s[j] === "-") j++;
            while (j < s.length && /[0-9]/.test(s[j])) j++;
          }
        }
        const val = parseFloat(s.slice(i, j));
        if (Number.isNaN(val)) throw new Error("无法解析数字: " + s.slice(i, j));
        tokens.push({ type: "num", value: val });
        i = j;
        continue;
      }
      if (/[a-zA-Z_]/.test(ch)) {
        let j = i;
        while (j < s.length && /[a-zA-Z0-9_]/.test(s[j])) j++;
        tokens.push({ type: "id", value: s.slice(i, j) });
        i = j;
        continue;
      }
      if ("+-*/^(),".includes(ch)) {
        tokens.push({ type: "op", value: ch });
        i++;
        continue;
      }
      throw new Error("不支持的字符: " + ch);
    }

    // 插入隐式乘法：如 2x, 2sin(x), (x+1)(x-1), x(x+1), pi*x
    const out = [];
    for (let k = 0; k < tokens.length; k++) {
      const curr = tokens[k];
      if (out.length > 0) {
        const prev = out[out.length - 1];
        const prevIsVal =
          prev.type === "num" ||
          (prev.type === "op" && prev.value === ")") ||
          (prev.type === "id" && !FUNCTIONS[prev.value]);
        const currStartsVal =
          curr.type === "num" ||
          curr.type === "id" ||
          (curr.type === "op" && curr.value === "(");
        if (prevIsVal && currStartsVal) {
          out.push({ type: "op", value: "*" });
        }
      }
      out.push(curr);
    }
    return out;
  }

  function compileExpression(expr, varName = "x") {
    const tokens = tokenize(expr);
    if (tokens.length === 0) throw new Error("表达式不能为空");
    let pos = 0;

    function peek() {
      return tokens[pos];
    }
    function consume() {
      return tokens[pos++];
    }

    function parseAddSub() {
      let node = parseMulDiv();
      while (peek() && peek().type === "op" && (peek().value === "+" || peek().value === "-")) {
        const op = consume().value;
        const right = parseMulDiv();
        node = { type: "bin", op, left: node, right };
      }
      return node;
    }

    function parseMulDiv() {
      let node = parseUnary();
      while (peek() && peek().type === "op" && (peek().value === "*" || peek().value === "/")) {
        const op = consume().value;
        const right = parseUnary();
        node = { type: "bin", op, left: node, right };
      }
      return node;
    }

    function parseUnary() {
      if (peek() && peek().type === "op" && (peek().value === "+" || peek().value === "-")) {
        const op = consume().value;
        const arg = parseUnary();
        return op === "-" ? { type: "neg", arg } : arg;
      }
      return parsePower();
    }

    function parsePower() {
      let left = parsePrimary();
      if (peek() && peek().type === "op" && peek().value === "^") {
        consume();
        const right = parseUnary();
        return { type: "pow", left, right };
      }
      return left;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error("表达式不完整");
      if (tok.type === "num") {
        consume();
        return { type: "num", value: tok.value };
      }
      if (tok.type === "op" && tok.value === "(") {
        consume();
        const inner = parseAddSub();
        if (!peek() || peek().value !== ")") throw new Error("缺少右括号 )");
        consume();
        return inner;
      }
      if (tok.type === "id") {
        consume();
        const name = tok.value;
        if (FUNCTIONS[name]) {
          if (!peek() || peek().value !== "(") {
            throw new Error(`函数 ${name} 后需要括号 ()`);
          }
          consume();
          const arg = parseAddSub();
          if (!peek() || peek().value !== ")") {
            throw new Error(`函数 ${name} 缺少右括号 )`);
          }
          consume();
          return { type: "fn", fn: FUNCTIONS[name], arg };
        }
        if (Object.prototype.hasOwnProperty.call(CONSTANTS, name)) {
          return { type: "num", value: CONSTANTS[name] };
        }
        if (name === varName || name === "x" || name === "t") {
          return { type: "var" };
        }
        throw new Error(`未知标识符: ${name}`);
      }
      throw new Error(`语法错误: ${tok.value}`);
    }

    const ast = parseAddSub();
    if (pos < tokens.length) {
      throw new Error(`多余的符号: ${tokens[pos].value}`);
    }

    function evalAst(node, v) {
      switch (node.type) {
        case "num":
          return node.value;
        case "var":
          return v;
        case "neg":
          return -evalAst(node.arg, v);
        case "bin": {
          const l = evalAst(node.left, v);
          const r = evalAst(node.right, v);
          if (node.op === "+") return l + r;
          if (node.op === "-") return l - r;
          if (node.op === "*") return l * r;
          if (node.op === "/") return r === 0 ? NaN : l / r;
          return NaN;
        }
        case "pow":
          return safePow(evalAst(node.left, v), evalAst(node.right, v));
        case "fn":
          return node.fn(evalAst(node.arg, v));
        default:
          return NaN;
      }
    }

    return function (v) {
      try {
        const res = evalAst(ast, v);
        return Number.isFinite(res) ? res : NaN;
      } catch {
        return NaN;
      }
    };
  }

  /**
   * 高精度一阶/二阶导数（带左右导数检测尖点与奇点）
   */
  function numericalDerivatives(fn, x) {
    const y0 = fn(x);
    if (!Number.isFinite(y0)) {
      return { y: NaN, d1: NaN, d2: NaN, isSingular: true };
    }

    const h = 1e-4;
    const h2 = 2e-4;
    const yp = fn(x + h);
    const ym = fn(x - h);
    const yp2 = fn(x + h2);
    const ym2 = fn(x - h2);

    if (!Number.isFinite(yp) || !Number.isFinite(ym)) {
      return { y: y0, d1: NaN, d2: NaN, isSingular: true };
    }

    // 左右单侧导数用于检测尖点（如 |x|^(2/3) 或 |x|）
    const dRight = (yp - y0) / h;
    const dLeft = (y0 - ym) / h;
    const dRightSmall = (fn(x + 1e-5) - y0) / 1e-5;
    const dLeftSmall = (y0 - fn(x - 1e-5)) / 1e-5;

    const jumpRatio =
      Math.abs(dRightSmall - dLeftSmall) /
      (1 + Math.max(Math.abs(dRightSmall), Math.abs(dLeftSmall)));

    const isCusp =
      !Number.isFinite(dRightSmall) ||
      !Number.isFinite(dLeftSmall) ||
      Math.abs(dRightSmall) > 1e4 ||
      Math.abs(dLeftSmall) > 1e4 ||
      (Math.abs(dRightSmall - dLeftSmall) > 0.35 && jumpRatio > 0.25);

    if (isCusp) {
      return {
        y: y0,
        d1: (dRight + dLeft) * 0.5,
        d2: Infinity,
        isSingular: true,
        dLeft: dLeftSmall,
        dRight: dRightSmall,
      };
    }

    let d1, d2;
    if (Number.isFinite(yp2) && Number.isFinite(ym2)) {
      // 四阶中心差分
      d1 = (-yp2 + 8 * yp - 8 * ym + ym2) / (12 * h);
      d2 = (-yp2 + 16 * yp - 30 * y0 + 16 * ym - ym2) / (12 * h * h);
    } else {
      d1 = (yp - ym) / (2 * h);
      d2 = (yp - 2 * y0 + ym) / (h * h);
    }

    // 清理浮点极小噪声（如直线的二阶导数）
    if (Math.abs(d2) < 1e-6) d2 = 0;
    if (Math.abs(d1) < 1e-9) d1 = 0;

    return { y: y0, d1, d2, isSingular: false };
  }

  /**
   * 显函数 y = f(x) 在 x0 处的曲率与曲率圆
   */
  function computeExplicitCurvature(fn, x0) {
    const info = numericalDerivatives(fn, x0);
    if (!Number.isFinite(info.y)) {
      return { valid: false, isSingular: true };
    }
    if (info.isSingular) {
      return {
        valid: true,
        isSingular: true,
        x: x0,
        y: info.y,
        d1: info.d1,
        d2: Infinity,
        K: Infinity,
        rho: 0,
        cx: NaN,
        cy: NaN,
        tx: 1,
        ty: 0,
      };
    }

    const { y, d1, d2 } = info;
    const denom = Math.pow(1 + d1 * d1, 1.5);
    const K = Math.abs(d2) / denom;
    const isFlat = K < 1e-6;
    const rho = isFlat ? Infinity : 1 / K;

    let cx = NaN;
    let cy = NaN;
    if (!isFlat) {
      const factor = (1 + d1 * d1) / d2;
      cx = x0 - d1 * factor;
      cy = y + factor;
    }

    const tNorm = Math.hypot(1, d1);
    return {
      valid: true,
      isSingular: false,
      isFlat,
      x: x0,
      y,
      d1,
      d2,
      K: isFlat ? 0 : K,
      rho,
      cx,
      cy,
      tx: 1 / tNorm,
      ty: d1 / tNorm,
    };
  }

  /**
   * 参数方程 (x(t), y(t)) 在 t0 处的曲率与曲率圆
   */
  function computeParametricCurvature(fnX, fnY, t0) {
    const dx = numericalDerivatives(fnX, t0);
    const dy = numericalDerivatives(fnY, t0);
    if (!Number.isFinite(dx.y) || !Number.isFinite(dy.y)) {
      return { valid: false, isSingular: true };
    }
    const speedSq = dx.d1 * dx.d1 + dy.d1 * dy.d1;
    if (dx.isSingular || dy.isSingular || speedSq < 1e-10) {
      return {
        valid: true,
        isSingular: true,
        x: dx.y,
        y: dy.y,
        xp: dx.d1,
        yp: dy.d1,
        xpp: dx.d2,
        ypp: dy.d2,
        K: Infinity,
        rho: 0,
        cx: NaN,
        cy: NaN,
        tx: 1,
        ty: 0,
      };
    }

    const cross = dx.d1 * dy.d2 - dy.d1 * dx.d2;
    const denom = Math.pow(speedSq, 1.5);
    const K = Math.abs(cross) / denom;
    const isFlat = K < 1e-6;
    const rho = isFlat ? Infinity : 1 / K;

    let cx = NaN;
    let cy = NaN;
    if (!isFlat) {
      cx = dx.y - (dy.d1 * speedSq) / cross;
      cy = dy.y + (dx.d1 * speedSq) / cross;
    }

    const speed = Math.sqrt(speedSq);
    return {
      valid: true,
      isSingular: false,
      isFlat,
      x: dx.y,
      y: dy.y,
      xp: dx.d1,
      yp: dy.d1,
      xpp: dx.d2,
      ypp: dy.d2,
      K: isFlat ? 0 : K,
      rho,
      cx,
      cy,
      tx: dx.d1 / speed,
      ty: dy.d1 / speed,
    };
  }

  /**
   * 拉格朗日中值定理数值求解与适用性检验
   * 返回：{ valid, applicable, reason, defectT, y1, y2, avgSlope, xis: [{xi, y, slope}] }
   */
  function solveLagrangeMVT(fn, t1, t2) {
    if (t2 <= t1 + 1e-6) {
      return { valid: false, applicable: false, reason: "请保证 t₂ > t₁" };
    }
    const y1 = fn(t1);
    const y2 = fn(t2);
    if (!Number.isFinite(y1) || !Number.isFinite(y2)) {
      return { valid: false, applicable: false, reason: "端点函数值无定义" };
    }

    const avgSlope = (y2 - y1) / (t2 - t1);

    // 1. 扫描区间内是否存在间断点（跳跃）或不可导尖点
    const N = 400;
    const dt = (t2 - t1) / N;
    let defectType = null;
    let defectT = null;

    // 估算函数量级用于跳跃阈值
    let yMin = Math.min(y1, y2);
    let yMax = Math.max(y1, y2);
    const ys = new Array(N + 1);
    for (let i = 0; i <= N; i++) {
      const ti = t1 + i * dt;
      const yi = fn(ti);
      ys[i] = yi;
      if (Number.isFinite(yi)) {
        if (yi < yMin) yMin = yi;
        if (yi > yMax) yMax = yi;
      }
    }
    const ySpan = Math.max(1, yMax - yMin);

    for (let i = 1; i < N; i++) {
      const ti = t1 + i * dt;
      if (!Number.isFinite(ys[i])) {
        defectType = "discontinuous";
        defectT = ti;
        break;
      }
      const stepL = Math.abs(ys[i] - ys[i - 1]);
      const stepR = Math.abs(ys[i + 1] - ys[i]);
      // 检测局部骤跳（间断点）
      if (stepL > 0.14 * ySpan && stepL > 8 * stepR) {
        const mid = t1 + (i - 0.5) * dt;
        const leftV = fn(mid - 1e-4);
        const rightV = fn(mid + 1e-4);
        if (Math.abs(rightV - leftV) > 0.08 * ySpan) {
          defectType = "discontinuous";
          defectT = mid;
          break;
        }
      }
      // 检测一阶导数突变（折点/尖点）
      const sL = (ys[i] - ys[i - 1]) / dt;
      const sR = (ys[i + 1] - ys[i]) / dt;
      if (Math.abs(sR - sL) > Math.max(2.5, 0.35 * ySpan)) {
        // 用更小步长精定位确认是否不可导
        let bestT = ti;
        let maxJump = 0;
        for (let k = -4; k <= 4; k++) {
          const tc = ti + k * (dt * 0.25);
          if (tc <= t1 + 1e-4 || tc >= t2 - 1e-4) continue;
          const dl = (fn(tc) - fn(tc - 1e-4)) / 1e-4;
          const dr = (fn(tc + 1e-4) - fn(tc)) / 1e-4;
          const diff = Math.abs(dr - dl);
          if (diff > maxJump) {
            maxJump = diff;
            bestT = tc;
          }
        }
        const dl2 = (fn(bestT) - fn(bestT - 1e-5)) / 1e-5;
        const dr2 = (fn(bestT + 1e-5) - fn(bestT)) / 1e-5;
        if (Math.abs(dr2 - dl2) > Math.max(1.5, 0.2 * ySpan)) {
          defectType = "nondiff";
          defectT = bestT;
          break;
        }
      }
    }

    if (defectType) {
      return {
        valid: true,
        applicable: false,
        defectType,
        defectT,
        reason:
          defectType === "discontinuous"
            ? `区间内 t ≈ ${defectT.toFixed(2)} 处存在间断（阈值阶跃突变），不满足连续性条件，拉格朗日中值定理不适用！`
            : `区间内 t ≈ ${defectT.toFixed(2)} 处存在折点/尖点（左右导数不等），不满足可导性条件，拉格朗日中值定理不适用！`,
        y1,
        y2,
        avgSlope,
        xis: [],
      };
    }

    // 2. 区间连续且可导，求解 f'(ξ) - avgSlope = 0
    function g(t) {
      const h = 1e-5;
      return (fn(t + h) - fn(t - h)) / (2 * h) - avgSlope;
    }

    const xis = [];
    const M = 320;
    const step = (t2 - t1) / M;
    let prevT = t1 + 1e-4;
    let prevG = g(prevT);

    for (let i = 1; i <= M; i++) {
      const currT = i === M ? t2 - 1e-4 : t1 + i * step;
      const currG = g(currT);

      if (Math.abs(currG) < 1e-7) {
        addRoot(xis, currT, fn, avgSlope);
      } else if (prevG * currG < 0) {
        // 二分法精修至 1e-10
        let a = prevT;
        let b = currT;
        let ga = prevG;
        for (let iter = 0; iter < 50; iter++) {
          const mid = 0.5 * (a + b);
          const gm = g(mid);
          if (Math.abs(gm) < 1e-11 || b - a < 1e-10) {
            a = b = mid;
            break;
          }
          if (ga * gm <= 0) {
            b = mid;
          } else {
            a = mid;
            ga = gm;
          }
        }
        addRoot(xis, 0.5 * (a + b), fn, avgSlope);
      }
      prevT = currT;
      prevG = currG;
    }

    // 兜底：若函数接近线性（g 处处为 0），取中点
    if (xis.length === 0) {
      const mid = 0.5 * (t1 + t2);
      const gm = g(mid);
      if (Math.abs(gm) < 1e-3) {
        addRoot(xis, mid, fn, avgSlope);
      }
    }

    return {
      valid: true,
      applicable: true,
      defectType: null,
      defectT: null,
      reason: "",
      y1,
      y2,
      avgSlope,
      xis,
    };
  }

  function addRoot(list, xi, fn, avgSlope) {
    for (const item of list) {
      if (Math.abs(item.xi - xi) < 1e-2) return;
    }
    const h = 1e-5;
    const slope = (fn(xi + h) - fn(xi - h)) / (2 * h);
    list.push({
      xi,
      y: fn(xi),
      slope,
      err: Math.abs(slope - avgSlope),
    });
  }

  global.MathEngine = {
    compileExpression,
    numericalDerivatives,
    computeExplicitCurvature,
    computeParametricCurvature,
    solveLagrangeMVT,
  };
})(window);
