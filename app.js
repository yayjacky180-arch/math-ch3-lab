/**
 * app.js
 * 高等数学（第三章）微分中值定理与曲率交互实验平台 — 主交互与高分屏 Canvas 绘图引擎
 */
(function () {
  "use strict";

  const ME = window.MathEngine;

  // =========================================================================
  // 全局状态
  // =========================================================================
  let activeTab = "curvature"; // "curvature" | "mvt"
  let isPlaying = false;
  let animRafId = null;
  let animLastTs = 0;

  // ---------- 模块一：曲率状态 ----------
  const CURV_PRESETS = {
    spine: {
      name: "脊柱侧弯曲线",
      mode: "explicit",
      exprY: "1.3*sin(0.85*x) + 0.35*sin(1.7*x)",
      xMin: -4.2,
      xMax: 4.2,
      pt: 1.45,
      view: { cx: 0, cy: 0, span: 10.5 },
      kScale: 1.8,
      context:
        "【康复医学 · 脊柱侧弯评估】模拟青少年特发性脊柱侧弯的 S 形冠状面中心线。曲率 K 越大（曲线越红越粗、曲率圆半径 ρ 越小），代表该节段椎体弯曲越剧烈、椎间盘非对称受压与应力集中越显著。",
    },
    vessel: {
      name: "血管弓形弯曲（参数方程）",
      mode: "parametric",
      exprXt: "2.4*cos(t) + 0.55*cos(2*t)",
      exprYt: "2.1*sin(t)",
      tMin: 0,
      tMax: 6.2832,
      pt: 0.72,
      view: { cx: 0, cy: 0, span: 9.2 },
      kScale: 1.5,
      context:
        "【生物医学工程 · 血管弯曲应力】利用参数方程模拟主动脉弓/分叉血管弯曲段。曲率极大处对应血流二次流与血管壁弯曲应力高发区，也是导管/内窥镜通过腔道时最易发生弯折卡顿的位置。",
    },
    prosthesis: {
      name: "假肢关节平滑轨迹",
      mode: "explicit",
      exprY: "2.2*exp(-0.35*x^2)",
      xMin: -4.0,
      xMax: 4.0,
      pt: 0.0,
      view: { cx: 0, cy: 0.6, span: 9.5 },
      kScale: 1.6,
      context:
        "【康复工程 · 假肢膝关节运动平滑性】高斯平滑轨迹在步态摆动相最高点（x₀=0）处曲率最大但处处连续平滑，无突变冲击；曲率分析可用于优化假肢关节轨迹规划，降低残肢界面的瞬时剪切载荷。",
    },
    circle: {
      name: "标准圆（K ≡ 1/R）",
      mode: "parametric",
      exprXt: "2*cos(t)",
      exprYt: "2*sin(t)",
      tMin: 0,
      tMax: 6.2832,
      pt: 0.9,
      view: { cx: 0, cy: 0, span: 7.5 },
      kScale: 1.2,
      context:
        "【关键案例验证 · 圆】半径 R = 2 的标准圆处处曲率恒等：K ≡ 1/R = 0.500，曲率半径 ρ ≡ 2.000，曲率中心恒为原点 (0, 0)，曲率圆与原圆完全重合。",
    },
    parabola: {
      name: "抛物线 y = x²",
      mode: "explicit",
      exprY: "x^2",
      xMin: -2.6,
      xMax: 2.6,
      pt: 0.0,
      view: { cx: 0, cy: 1.8, span: 7.2 },
      kScale: 2.2,
      context:
        "【关键案例验证 · 抛物线】对于 y = x²，K(x) = 2 / (1 + 4x²)^(3/2)。在顶点 x₀ = 0 处曲率达到全局最大值 K = 2.000（曲率半径 ρ = 0.500）；沿两侧远离顶点时，曲线逐渐变直，曲率单调趋近于 0。",
    },
    line: {
      name: "直线 y = 0.6x + 0.5",
      mode: "explicit",
      exprY: "0.6*x + 0.5",
      xMin: -4.0,
      xMax: 4.0,
      pt: 0.5,
      view: { cx: 0, cy: 0.5, span: 9.0 },
      kScale: 1.0,
      context:
        "【关键案例验证 · 直线】直线的二阶导数恒为 y'' ≡ 0，因此处处曲率 K ≡ 0，曲率半径 ρ = ∞（可视为半径无穷大的圆），表示曲线完全没有弯曲。",
    },
    cusp: {
      name: "带尖点曲线对比 y = 1.5|x|^(2/3)",
      mode: "explicit",
      exprY: "1.5*abs(x)^(2/3)",
      xMin: -3.5,
      xMax: 3.5,
      pt: 0.0,
      view: { cx: 0, cy: 1.5, span: 8.5 },
      kScale: 2.5,
      context:
        "【拓展对比 · 平滑曲线 vs 带尖点曲线】与平滑假肢轨迹不同，该曲线在 x₀ = 0 处形成尖点（一阶导数发散、曲率 K → ∞、曲率半径 ρ → 0）。在生物材料支架与植入物曲面设计中，此类尖角会导致极端应力集中与疲劳损伤。",
    },
  };

  const curvState = {
    presetKey: "spine",
    mode: "explicit",
    exprY: CURV_PRESETS.spine.exprY,
    exprXt: CURV_PRESETS.vessel.exprXt,
    exprYt: CURV_PRESETS.vessel.exprYt,
    fnY: null,
    fnX: null,
    fnYt: null,
    xMin: -4.2,
    xMax: 4.2,
    tMin: 0,
    tMax: 6.2832,
    pt: 1.45,
    kScale: 1.8,
    showHeatmap: true,
    showOscCircle: true,
    showTangentNormal: true,
    showEvolute: false,
    view: { cx: 0, cy: 0, span: 10.5 },
    animDir: 1,
    dragging: false,
    dragStart: null,
    dragMoved: false,
  };

  // ---------- 模块二：中值定理状态 ----------
  const MVT_PRESETS = {
    rehab: {
      name: "康复恢复曲线 ROM",
      formulaHtml: "f(t) = A · (1 − e<sup>−k·t</sup>)",
      labelA: "恢复上限 A（最大关节活动度 °）=",
      labelK: "恢复速率常数 k（1/周）=",
      unitX: "训练时间 t (周)",
      unitY: "关节活动度 ROM (°)",
      A: 120,
      k: 0.35,
      t1: 1.0,
      t2: 6.0,
      tMin: 0,
      tMax: 10,
      yMaxHint: 145,
      buildFn: (A, k) => (t) => A * (1 - Math.exp(-k * t)),
      context:
        "【康复医学 · 关节活动度（ROM）恢复】患者术后关节活动度随康复训练时间呈指数渐近恢复。拉格朗日中值定理保证：在任意训练周期 [t₁, t₂] 内，必存在某一时刻 ξ，其瞬时恢复速率 f'(ξ) 恰好等于该周期的平均恢复速率；早期窗口平均恢复速率最大，对应康复训练的黄金窗口期。",
    },
    pk: {
      name: "血药浓度衰减 C(t)",
      formulaHtml: "C(t) = A · e<sup>−k·t</sup>",
      labelA: "初始血药浓度 C₀ (mg/L) =",
      labelK: "消除速率常数 k (1/h) =",
      unitX: "给药后时间 t (h)",
      unitY: "血药浓度 C(t) (mg/L)",
      A: 100,
      k: 0.32,
      t1: 0.8,
      t2: 5.5,
      tMin: 0,
      tMax: 10,
      yMaxHint: 120,
      buildFn: (A, k) => (t) => A * Math.exp(-k * t),
      context:
        "【生物工程 · 药物一级动力学衰减】静脉推注后血药浓度按指数规律衰减。在观测窗口 [t₁, t₂] 内，利用中值时刻 ξ 处的瞬时消除速率 C'(ξ) 与增量公式 ΔC = C'(ξ)·Δt，可精确解释该时段内的总体药物清除量。",
    },
    logistic: {
      name: "Logistic 细胞增长",
      formulaHtml: "N(t) = A / (1 + e<sup>−k·(t − 5)</sup>)",
      labelA: "环境容纳量 A (×10⁴ 细胞) =",
      labelK: "增长速率常数 k (1/h) =",
      unitX: "培养时间 t (h)",
      unitY: "细胞数量 N(t) (×10⁴)",
      A: 140,
      k: 0.85,
      t1: 1.5,
      t2: 8.5,
      tMin: 0,
      tMax: 10,
      yMaxHint: 165,
      buildFn: (A, k) => (t) => A / (1 + Math.exp(-k * (t - 5))),
      context:
        "【生物工程 · Logistic 细胞/组织增殖】S 型生长曲线在拐点 t = 5 附近瞬时增殖速率最大。拖动区间 [t₁, t₂] 时，可能出现两个满足 f'(ξ) = 平均速率 的中值点 ξ₁、ξ₂（分别位于加速期与减速期），直观呈现中值定理“至少存在一点”的深刻含义。",
    },
    cusp_rehab: {
      name: "分段康复尖点（不可导）",
      formulaHtml: "f(t) = A − 0.28·A·|t − 4|（t = 4 处折点不可导）",
      labelA: "峰值肌力指标 A =",
      labelK: "调节系数 k（展示用）=",
      unitX: "训练时间 t (周)",
      unitY: "肌力评估指标 f(t)",
      A: 100,
      k: 0.5,
      t1: 1.5,
      t2: 6.5,
      tMin: 0,
      tMax: 10,
      yMaxHint: 125,
      buildFn: (A) => (t) => A - 0.28 * A * Math.abs(t - 4),
      context:
        "【拓展对比 · 不可导的生理分段数据】模拟康复训练在第 4 周因方案骤变产生的折点（连续但在 t = 4 处左导数 > 0、右导数 < 0，不可导）。当区间跨越 t = 4 时（如 [1.5, 6.5]），弦斜率为 0，但区间内不存在任何切线斜率为 0 的点，直观说明拉格朗日中值定理必须满足“开区间可导”条件！",
    },
    jump_rehab: {
      name: "阈值阶跃突变（不连续）",
      formulaHtml: "f(t) = 0.35A + 0.05At + 0.35A·step(t − 4)（t = 4 处阶跃）",
      labelA: "指标基数 A =",
      labelK: "调节系数 k（展示用）=",
      unitX: "观测时间 t (h)",
      unitY: "生理响应指标 f(t)",
      A: 100,
      k: 0.5,
      t1: 1.5,
      t2: 6.5,
      tMin: 0,
      tMax: 10,
      yMaxHint: 135,
      buildFn: (A) => (t) => 0.35 * A + 0.05 * A * t + (t >= 4 ? 0.35 * A : 0),
      context:
        "【拓展对比 · 不连续的生理阈值突变】模拟神经电位触发或术后药物二次给药导致的阶跃跳跃（t = 4 处间断）。区间内割线斜率显著高于两侧平滑斜率，找不到任何平行切线，说明“闭区间连续”是中值定理不可或缺的前提。",
    },
    custom: {
      name: "自定义函数 f(t)",
      formulaHtml: "自定义生理/数学模型 f(t)",
      labelA: "参数 A =",
      labelK: "参数 k =",
      unitX: "时间 t",
      unitY: "f(t)",
      A: 100,
      k: 0.35,
      t1: 1.0,
      t2: 6.0,
      tMin: 0,
      tMax: 10,
      yMaxHint: 120,
      buildFn: null,
      context:
        "【自定义函数探究】自由输入任意函数表达式 f(t)（如 100*(1-exp(-0.35*t))、50*sin(0.7*t)+60、100-20*abs(t-4)），即时验证拉格朗日中值定理与增量估算公式。",
    },
  };

  const mvtState = {
    presetKey: "rehab",
    A: 120,
    k: 0.35,
    t1: 1.0,
    t2: 6.0,
    tMin: 0,
    tMax: 10,
    customExpr: "100*(1 - exp(-0.35*t))",
    fn: null,
    animPhase: 0,
  };

  // =========================================================================
  // DOM 引用
  // =========================================================================
  const el = {
    tabCurvature: document.getElementById("tabCurvature"),
    tabMvt: document.getElementById("tabMvt"),
    panelCurvature: document.getElementById("panelCurvature"),
    panelMvt: document.getElementById("panelMvt"),
    btnAutoPlay: document.getElementById("btnAutoPlay"),
    autoPlayIcon: document.getElementById("autoPlayIcon"),
    autoPlayText: document.getElementById("autoPlayText"),
    btnResetView: document.getElementById("btnResetView"),

    // Curvature controls
    btnModeExplicit: document.getElementById("btnModeExplicit"),
    btnModeParam: document.getElementById("btnModeParam"),
    explicitInputs: document.getElementById("explicitInputs"),
    paramInputs: document.getElementById("paramInputs"),
    curvExprY: document.getElementById("curvExprY"),
    curvExprXt: document.getElementById("curvExprXt"),
    curvExprYt: document.getElementById("curvExprYt"),
    paramTMin: document.getElementById("paramTMin"),
    paramTMax: document.getElementById("paramTMax"),
    btnApplyCurv: document.getElementById("btnApplyCurv"),
    btnApplyParam: document.getElementById("btnApplyParam"),
    curvExprError: document.getElementById("curvExprError"),
    curvPtLabel: document.getElementById("curvPtLabel"),
    curvPtNumber: document.getElementById("curvPtNumber"),
    curvPtSlider: document.getElementById("curvPtSlider"),
    curvTickMin: document.getElementById("curvTickMin"),
    curvTickMid: document.getElementById("curvTickMid"),
    curvTickMax: document.getElementById("curvTickMax"),
    chkHeatmap: document.getElementById("chkHeatmap"),
    chkOscCircle: document.getElementById("chkOscCircle"),
    chkTangentNormal: document.getElementById("chkTangentNormal"),
    chkEvolute: document.getElementById("chkEvolute"),
    curvContextDesc: document.getElementById("curvContextDesc"),
    curvFormulaPill: document.getElementById("curvFormulaPill"),
    lblCurvPos: document.getElementById("lblCurvPos"),
    lblCurvD1: document.getElementById("lblCurvD1"),
    lblCurvD2: document.getElementById("lblCurvD2"),
    valCurvPos: document.getElementById("valCurvPos"),
    valCurvD1: document.getElementById("valCurvD1"),
    valCurvD2: document.getElementById("valCurvD2"),
    valCurvK: document.getElementById("valCurvK"),
    valCurvRho: document.getElementById("valCurvRho"),
    valCurvCenter: document.getElementById("valCurvCenter"),
    curvCanvas: document.getElementById("curvCanvas"),
    curvConclusionBanner: document.getElementById("curvConclusionBanner"),
    curvConclusionText: document.getElementById("curvConclusionText"),

    // MVT controls
    mvtFormulaBox: document.getElementById("mvtFormulaBox"),
    mvtCustomWrap: document.getElementById("mvtCustomWrap"),
    mvtCustomExpr: document.getElementById("mvtCustomExpr"),
    btnApplyMvtCustom: document.getElementById("btnApplyMvtCustom"),
    mvtExprError: document.getElementById("mvtExprError"),
    mvtParamSliders: document.getElementById("mvtParamSliders"),
    lblMvtA: document.getElementById("lblMvtA"),
    lblMvtK: document.getElementById("lblMvtK"),
    mvtANum: document.getElementById("mvtANum"),
    mvtASlider: document.getElementById("mvtASlider"),
    mvtKNum: document.getElementById("mvtKNum"),
    mvtKSlider: document.getElementById("mvtKSlider"),
    mvtT1Num: document.getElementById("mvtT1Num"),
    mvtT1Slider: document.getElementById("mvtT1Slider"),
    mvtT2Num: document.getElementById("mvtT2Num"),
    mvtT2Slider: document.getElementById("mvtT2Slider"),
    mvtContextDesc: document.getElementById("mvtContextDesc"),
    valMvtEnds: document.getElementById("valMvtEnds"),
    valMvtAvg: document.getElementById("valMvtAvg"),
    valMvtXi: document.getElementById("valMvtXi"),
    valMvtInst: document.getElementById("valMvtInst"),
    valMvtEst: document.getElementById("valMvtEst"),
    valMvtTrue: document.getElementById("valMvtTrue"),
    mvtStatusPill: document.getElementById("mvtStatusPill"),
    mvtCanvas: document.getElementById("mvtCanvas"),
    mvtConclusionBanner: document.getElementById("mvtConclusionBanner"),
    mvtConclusionText: document.getElementById("mvtConclusionText"),
  };

  // =========================================================================
  // 工具函数
  // =========================================================================
  function fmt(v, digits = 3) {
    if (!Number.isFinite(v)) return "∞";
    if (Math.abs(v) < 1e-9) return (0).toFixed(digits);
    if (Math.abs(v) > 9999) return v.toExponential(2);
    return v.toFixed(digits);
  }

  /**
   * 曲率热力色映射（蓝 -> 青 -> 琥珀 -> 猩红）
   */
  function curvatureColor(K, kScale) {
    if (!Number.isFinite(K)) return "#e11d48";
    const t = Math.max(0, Math.min(1, K / Math.max(0.2, kScale)));
    const stops = [
      [0.0, [2, 132, 199]],   // #0284c7
      [0.33, [13, 148, 136]], // #0d9488
      [0.66, [245, 158, 11]], // #f59e0b
      [1.0, [225, 29, 72]],   // #e11d48
    ];
    for (let i = 0; i < stops.length - 1; i++) {
      const [t0, c0] = stops[i];
      const [t1, c1] = stops[i + 1];
      if (t >= t0 && t <= t1) {
        const u = (t - t0) / (t1 - t0);
        const r = Math.round(c0[0] + u * (c1[0] - c0[0]));
        const g = Math.round(c0[1] + u * (c1[1] - c0[1]));
        const b = Math.round(c0[2] + u * (c1[2] - c0[2]));
        return `rgb(${r},${g},${b})`;
      }
    }
    return "rgb(225,29,72)";
  }

  function niceStep(range, targetTicks = 8) {
    const raw = range / targetTicks;
    const pow10 = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / pow10;
    let nice;
    if (norm < 1.5) nice = 1;
    else if (norm < 3) nice = 2;
    else if (norm < 7) nice = 5;
    else nice = 10;
    return nice * pow10;
  }

  function resizeCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(300, Math.round(rect.width));
    const h = Math.max(240, Math.round(rect.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  // =========================================================================
  // 模块一：曲率与曲率圆逻辑
  // =========================================================================
  function compileCurvatureExpressions() {
    el.curvExprError.classList.add("hidden");
    try {
      if (curvState.mode === "explicit") {
        curvState.fnY = ME.compileExpression(curvState.exprY, "x");
      } else {
        curvState.fnX = ME.compileExpression(curvState.exprXt, "t");
        curvState.fnYt = ME.compileExpression(curvState.exprYt, "t");
      }
      return true;
    } catch (err) {
      el.curvExprError.textContent = "表达式错误：" + err.message;
      el.curvExprError.classList.remove("hidden");
      return false;
    }
  }

  function setCurvMode(mode) {
    curvState.mode = mode;
    el.btnModeExplicit.classList.toggle("active", mode === "explicit");
    el.btnModeParam.classList.toggle("active", mode === "parametric");
    el.explicitInputs.classList.toggle("hidden", mode !== "explicit");
    el.paramInputs.classList.toggle("hidden", mode !== "parametric");

    if (mode === "explicit") {
      el.curvPtLabel.innerHTML = "考察点 <em>x<sub>0</sub></em> =";
      el.curvFormulaPill.innerHTML =
        "K = |y''| / (1 + y'²)<sup>3/2</sup> &nbsp;·&nbsp; ρ = 1 / K";
      el.lblCurvPos.textContent = "点坐标 (x₀, f(x₀))";
      el.lblCurvD1.textContent = "一阶导数 f'(x₀)";
      el.lblCurvD2.textContent = "二阶导数 f''(x₀)";
      syncCurvSliderRange(curvState.xMin, curvState.xMax, curvState.pt);
    } else {
      el.curvPtLabel.innerHTML = "参数点 <em>t<sub>0</sub></em> =";
      el.curvFormulaPill.innerHTML =
        "K = |x'y'' − y'x''| / (x'² + y'²)<sup>3/2</sup> &nbsp;·&nbsp; ρ = 1 / K";
      el.lblCurvPos.textContent = "点坐标 (x(t₀), y(t₀))";
      el.lblCurvD1.textContent = "速度矢量 (x', y')";
      el.lblCurvD2.textContent = "加速度 (x'', y'')";
      syncCurvSliderRange(curvState.tMin, curvState.tMax, curvState.pt);
    }
  }

  function syncCurvSliderRange(minVal, maxVal, ptVal) {
    const clamped = Math.max(minVal, Math.min(maxVal, ptVal));
    curvState.pt = clamped;
    el.curvPtSlider.min = String(minVal);
    el.curvPtSlider.max = String(maxVal);
    el.curvPtSlider.step = String(((maxVal - minVal) / 400).toFixed(4));
    el.curvPtSlider.value = String(clamped);
    el.curvPtNumber.value = clamped.toFixed(2);
    el.curvTickMin.textContent = minVal.toFixed(1);
    el.curvTickMid.textContent = ((minVal + maxVal) / 2).toFixed(1);
    el.curvTickMax.textContent = maxVal.toFixed(1);
  }

  function loadCurvPreset(key) {
    const p = CURV_PRESETS[key];
    if (!p) return;
    curvState.presetKey = key;
    curvState.kScale = p.kScale;
    curvState.view = { ...p.view };

    document.querySelectorAll("[data-curv-preset]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.curvPreset === key);
    });

    if (p.mode === "explicit") {
      curvState.exprY = p.exprY;
      curvState.xMin = p.xMin;
      curvState.xMax = p.xMax;
      curvState.pt = p.pt;
      el.curvExprY.value = p.exprY;
    } else {
      curvState.exprXt = p.exprXt;
      curvState.exprYt = p.exprYt;
      curvState.tMin = p.tMin;
      curvState.tMax = p.tMax;
      curvState.pt = p.pt;
      el.curvExprXt.value = p.exprXt;
      el.curvExprYt.value = p.exprYt;
      el.paramTMin.value = p.tMin.toFixed(2);
      el.paramTMax.value = p.tMax.toFixed(3);
    }

    setCurvMode(p.mode);
    el.curvContextDesc.textContent = p.context;
    compileCurvatureExpressions();
    renderCurvature();
  }

  function getCurvTransform(w, h) {
    // 严格 1:1 等比例缩放，保证曲率圆为真实正圆
    const scale = Math.min(w, h) / curvState.view.span;
    const toSx = (x) => w * 0.5 + (x - curvState.view.cx) * scale;
    const toSy = (y) => h * 0.5 - (y - curvState.view.cy) * scale;
    const toWx = (sx) => curvState.view.cx + (sx - w * 0.5) / scale;
    const toWy = (sy) => curvState.view.cy - (sy - h * 0.5) / scale;
    return { scale, toSx, toSy, toWx, toWy };
  }

  function renderCurvature() {
    const { ctx, w, h } = resizeCanvas(el.curvCanvas);
    ctx.clearRect(0, 0, w, h);

    const tf = getCurvTransform(w, h);
    drawEqualGrid(ctx, w, h, tf);

    // 1. 采样曲线与曲率
    const samples = [];
    const N = 360;
    if (curvState.mode === "explicit" && curvState.fnY) {
      const wLeft = Math.max(curvState.xMin - 4, tf.toWx(0) - 0.5);
      const wRight = Math.min(curvState.xMax + 4, tf.toWx(w) + 0.5);
      const startX = Math.min(curvState.xMin, wLeft);
      const endX = Math.max(curvState.xMax, wRight);
      const dx = (endX - startX) / N;
      for (let i = 0; i <= N; i++) {
        const x = startX + i * dx;
        const c = ME.computeExplicitCurvature(curvState.fnY, x);
        if (c.valid && Number.isFinite(c.y) && Math.abs(c.y) < 1e4) {
          samples.push(c);
        } else {
          samples.push(null);
        }
      }
    } else if (curvState.mode === "parametric" && curvState.fnX && curvState.fnYt) {
      const dt = (curvState.tMax - curvState.tMin) / N;
      for (let i = 0; i <= N; i++) {
        const t = curvState.tMin + i * dt;
        const c = ME.computeParametricCurvature(curvState.fnX, curvState.fnYt, t);
        if (c.valid && Number.isFinite(c.x) && Number.isFinite(c.y)) {
          samples.push(c);
        } else {
          samples.push(null);
        }
      }
    }

    // 2. 可选绘制渐屈线（曲率中心轨迹）
    if (curvState.showEvolute) {
      ctx.save();
      ctx.strokeStyle = "rgba(124, 58, 237, 0.35)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      let started = false;
      for (const s of samples) {
        if (!s || s.isFlat || s.isSingular || !Number.isFinite(s.cx) || !Number.isFinite(s.cy) || s.rho > 12) {
          started = false;
          continue;
        }
        const sx = tf.toSx(s.cx);
        const sy = tf.toSy(s.cy);
        if (!started) {
          ctx.moveTo(sx, sy);
          started = true;
        } else {
          ctx.lineTo(sx, sy);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // 3. 绘制原曲线（支持曲率热力着色与粗细映射）
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i];
      const b = samples[i + 1];
      if (!a || !b) continue;
      if (Math.hypot(b.x - a.x, b.y - a.y) > curvState.view.span * 0.4) continue;

      const avgK = Number.isFinite(a.K) && Number.isFinite(b.K) ? 0.5 * (a.K + b.K) : curvState.kScale;
      if (curvState.showHeatmap) {
        ctx.strokeStyle = curvatureColor(avgK, curvState.kScale);
        const norm = Math.min(1, avgK / Math.max(0.2, curvState.kScale));
        ctx.lineWidth = 2.6 + 4.2 * norm;
      } else {
        ctx.strokeStyle = "#0f766e";
        ctx.lineWidth = 3.0;
      }
      ctx.beginPath();
      ctx.moveTo(tf.toSx(a.x), tf.toSy(a.y));
      ctx.lineTo(tf.toSx(b.x), tf.toSy(b.y));
      ctx.stroke();
    }
    ctx.restore();

    // 4. 计算当前考察点曲率与曲率圆
    const cur =
      curvState.mode === "explicit"
        ? ME.computeExplicitCurvature(curvState.fnY, curvState.pt)
        : ME.computeParametricCurvature(curvState.fnX, curvState.fnYt, curvState.pt);

    if (cur && cur.valid && Number.isFinite(cur.x) && Number.isFinite(cur.y)) {
      const px = tf.toSx(cur.x);
      const py = tf.toSy(cur.y);

      // 绘制切线
      if (curvState.showTangentNormal && !cur.isSingular) {
        const len = curvState.view.span * 0.28;
        const x1 = cur.x - cur.tx * len;
        const y1 = cur.y - cur.ty * len;
        const x2 = cur.x + cur.tx * len;
        const y2 = cur.y + cur.ty * len;
        ctx.save();
        ctx.strokeStyle = "#0284c7";
        ctx.lineWidth = 2.0;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(tf.toSx(x1), tf.toSy(y1));
        ctx.lineTo(tf.toSx(x2), tf.toSy(y2));
        ctx.stroke();
        ctx.restore();
      }

      // 绘制曲率圆（密切圆）与曲率中心
      if (!cur.isSingular && !cur.isFlat && Number.isFinite(cur.cx) && Number.isFinite(cur.cy)) {
        const cxS = tf.toSx(cur.cx);
        const cyS = tf.toSy(cur.cy);
        const rPx = cur.rho * tf.scale;

        if (curvState.showOscCircle && rPx < 12000) {
          ctx.save();
          ctx.fillStyle = "rgba(124, 58, 237, 0.09)";
          ctx.strokeStyle = "#7c3aed";
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(cxS, cyS, rPx, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        if (curvState.showTangentNormal) {
          // 法线半径连线 P0 -> C
          ctx.save();
          ctx.strokeStyle = "#7c3aed";
          ctx.lineWidth = 1.8;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(cxS, cyS);
          ctx.stroke();
          ctx.restore();

          // 半径标注
          const mx = 0.5 * (px + cxS);
          const my = 0.5 * (py + cyS);
          if (rPx > 32 && rPx < 2500) {
            drawPillLabel(ctx, `ρ = ${fmt(cur.rho, 2)}`, mx, my - 10, "#6d28d9", "#f5f3ff");
          }

          // 曲率中心 C
          if (cxS > -30 && cxS < w + 30 && cyS > -30 && cyS < h + 30) {
            ctx.save();
            ctx.fillStyle = "#7c3aed";
            ctx.beginPath();
            ctx.arc(cxS, cyS, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
            drawPillLabel(ctx, `C(${fmt(cur.cx, 2)}, ${fmt(cur.cy, 2)})`, cxS, cyS + 16, "#5b21b6", "#ffffff");
          }
        }
      }

      // 尖点警示光环
      if (cur.isSingular) {
        ctx.save();
        ctx.strokeStyle = "#e11d48";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(px, py, 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        drawPillLabel(ctx, "尖点奇异：K → ∞，应力极端集中", px, py - 26, "#be123c", "#fff1f2");
      }

      // 考察点 P0
      ctx.save();
      ctx.fillStyle = "#e11d48";
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();

      const ptTag =
        curvState.mode === "explicit"
          ? `P₀(${fmt(cur.x, 2)}, ${fmt(cur.y, 2)})`
          : `P(t₀=${fmt(curvState.pt, 2)})`;
      drawPillLabel(ctx, ptTag, px + 14, py - 18, "#0f172a", "#ffffff");
    }

    updateCurvTelemetry(cur);
  }

  function updateCurvTelemetry(cur) {
    if (!cur || !cur.valid) {
      el.valCurvPos.textContent = "无定义";
      el.valCurvD1.textContent = "—";
      el.valCurvD2.textContent = "—";
      el.valCurvK.textContent = "—";
      el.valCurvRho.textContent = "—";
      el.valCurvCenter.textContent = "—";
      return;
    }

    el.valCurvPos.textContent = `(${fmt(cur.x, 2)}, ${fmt(cur.y, 2)})`;
    if (curvState.mode === "explicit") {
      el.valCurvD1.textContent = cur.isSingular ? "不存在" : fmt(cur.d1, 3);
      el.valCurvD2.textContent = cur.isSingular ? "∞（尖点）" : fmt(cur.d2, 3);
    } else {
      el.valCurvD1.textContent = `(${fmt(cur.xp, 2)}, ${fmt(cur.yp, 2)})`;
      el.valCurvD2.textContent = `(${fmt(cur.xpp, 2)}, ${fmt(cur.ypp, 2)})`;
    }

    if (cur.isSingular) {
      el.valCurvK.textContent = "→ ∞";
      el.valCurvRho.textContent = "→ 0";
      el.valCurvCenter.textContent = "重合于尖点";
      el.curvConclusionBanner.classList.add("warn");
      el.curvConclusionText.textContent =
        "当前处于曲线尖点处：曲率 K → ∞、曲率半径 ρ → 0。在脊柱/血管/生物材料结构中，此类非平滑尖角会导致极端应力集中与组织损伤！";
      return;
    }

    el.valCurvK.textContent = fmt(cur.K, 4);
    el.valCurvRho.textContent = cur.isFlat ? "∞（直线/拐点）" : fmt(cur.rho, 3);
    el.valCurvCenter.textContent = cur.isFlat
      ? "位于无穷远"
      : `(${fmt(cur.cx, 2)}, ${fmt(cur.cy, 2)})`;

    el.curvConclusionBanner.classList.remove("warn");
    if (cur.isFlat) {
      el.curvConclusionText.textContent =
        "当前点曲率 K = 0、曲率半径 ρ = ∞，曲线局部呈平直状态（直线或拐点），弯曲形变与弯曲应力为零。";
    } else if (cur.K >= curvState.kScale * 0.72) {
      el.curvConclusionBanner.classList.add("warn");
      el.curvConclusionText.textContent = `高曲率区域（K = ${fmt(cur.K, 3)}，ρ = ${fmt(cur.rho, 2)}）：密切圆显著缩小、曲线弯曲剧烈！在生物医学与康复工程中，该部位对应高弯曲应力集中区，需重点监测或结构减压。`;
    } else {
      el.curvConclusionText.textContent = `当前曲率 K = ${fmt(cur.K, 3)}，曲率半径 ρ = ${fmt(cur.rho, 2)}（满足 ρ = 1/K 反比关系）。曲率定量刻画曲线弯曲程度，可用于评估结构形变、应力集中与运动平滑性。`;
    }
  }

  function drawEqualGrid(ctx, w, h, tf) {
    const xMin = tf.toWx(0);
    const xMax = tf.toWx(w);
    const yMin = tf.toWy(h);
    const yMax = tf.toWy(0);
    const step = niceStep(xMax - xMin, 10);

    ctx.save();
    ctx.strokeStyle = "#eef2f7";
    ctx.lineWidth = 1;

    const startX = Math.floor(xMin / step) * step;
    for (let x = startX; x <= xMax + step * 0.5; x += step) {
      const sx = tf.toSx(x);
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, h);
      ctx.stroke();
    }

    const startY = Math.floor(yMin / step) * step;
    for (let y = startY; y <= yMax + step * 0.5; y += step) {
      const sy = tf.toSy(y);
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
      ctx.stroke();
    }

    // 坐标轴
    const axY = tf.toSy(0);
    const axX = tf.toSx(0);
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.5;
    if (axY >= 0 && axY <= h) {
      ctx.beginPath();
      ctx.moveTo(0, axY);
      ctx.lineTo(w, axY);
      ctx.stroke();
    }
    if (axX >= 0 && axX <= w) {
      ctx.beginPath();
      ctx.moveTo(axX, 0);
      ctx.lineTo(axX, h);
      ctx.stroke();
    }

    // 刻度文字
    ctx.fillStyle = "#64748b";
    ctx.font = "11px Consolas, monospace";
    const labelY = Math.max(16, Math.min(h - 8, axY + 14));
    for (let x = startX; x <= xMax; x += step) {
      if (Math.abs(x) < 1e-9) continue;
      const sx = tf.toSx(x);
      ctx.fillText(Number(x.toFixed(2)).toString(), sx + 3, labelY);
    }
    const labelX = Math.max(8, Math.min(w - 32, axX + 5));
    for (let y = startY; y <= yMax; y += step) {
      if (Math.abs(y) < 1e-9) continue;
      const sy = tf.toSy(y);
      ctx.fillText(Number(y.toFixed(2)).toString(), labelX, sy - 4);
    }
    ctx.restore();
  }

  function drawPillLabel(ctx, text, x, y, textColor, bgColor) {
    ctx.save();
    ctx.font = "bold 11.5px 'Microsoft YaHei', Consolas, sans-serif";
    const m = ctx.measureText(text);
    const padX = 7;
    const bw = m.width + padX * 2;
    const bh = 20;
    const bx = x - bw * 0.5;
    const by = y - bh * 0.5;

    ctx.fillStyle = bgColor;
    ctx.strokeStyle = "rgba(15, 23, 42, 0.14)";
    ctx.lineWidth = 1;
    roundRect(ctx, bx, by, bw, bh, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // =========================================================================
  // 模块二：拉格朗日中值定理逻辑
  // =========================================================================
  function rebuildMvtFn() {
    el.mvtExprError.classList.add("hidden");
    const p = MVT_PRESETS[mvtState.presetKey];
    if (mvtState.presetKey === "custom") {
      try {
        mvtState.fn = ME.compileExpression(mvtState.customExpr, "t");
      } catch (err) {
        el.mvtExprError.textContent = "表达式错误：" + err.message;
        el.mvtExprError.classList.remove("hidden");
        return false;
      }
    } else {
      mvtState.fn = p.buildFn(mvtState.A, mvtState.k);
    }
    return true;
  }

  function loadMvtPreset(key) {
    const p = MVT_PRESETS[key];
    if (!p) return;
    mvtState.presetKey = key;
    mvtState.A = p.A;
    mvtState.k = p.k;
    mvtState.t1 = p.t1;
    mvtState.t2 = p.t2;
    mvtState.tMin = p.tMin;
    mvtState.tMax = p.tMax;

    document.querySelectorAll("[data-mvt-preset]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mvtPreset === key);
    });

    el.mvtFormulaBox.innerHTML = p.formulaHtml;
    el.lblMvtA.textContent = p.labelA;
    el.lblMvtK.textContent = p.labelK;
    el.mvtContextDesc.textContent = p.context;

    const isCustom = key === "custom";
    el.mvtCustomWrap.classList.toggle("hidden", !isCustom);
    el.mvtParamSliders.classList.toggle("hidden", isCustom);

    el.mvtANum.value = p.A;
    el.mvtASlider.value = p.A;
    el.mvtKNum.value = p.k;
    el.mvtKSlider.value = p.k;
    el.mvtT1Num.value = p.t1.toFixed(1);
    el.mvtT1Slider.value = p.t1;
    el.mvtT2Num.value = p.t2.toFixed(1);
    el.mvtT2Slider.value = p.t2;

    rebuildMvtFn();
    renderMvt();
  }

  function renderMvt() {
    const { ctx, w, h } = resizeCanvas(el.mvtCanvas);
    ctx.clearRect(0, 0, w, h);
    if (!mvtState.fn) return;

    const p = MVT_PRESETS[mvtState.presetKey];
    const pad = { left: 56, right: 28, top: 52, bottom: 44 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    // 采样曲线以确定 y 轴范围
    const N = 400;
    const pts = [];
    let yMin = Infinity;
    let yMax = -Infinity;
    for (let i = 0; i <= N; i++) {
      const t = mvtState.tMin + (i / N) * (mvtState.tMax - mvtState.tMin);
      const y = mvtState.fn(t);
      pts.push({ t, y });
      if (Number.isFinite(y)) {
        if (y < yMin) yMin = y;
        if (y > yMax) yMax = y;
      }
    }
    if (!Number.isFinite(yMin)) {
      yMin = 0;
      yMax = 100;
    }
    const yLo = Math.min(0, yMin - Math.max(5, (yMax - yMin) * 0.12));
    const yHi = Math.max(yMax + Math.max(10, (yMax - yMin) * 0.18), yLo + 20);

    const toSx = (t) => pad.left + ((t - mvtState.tMin) / (mvtState.tMax - mvtState.tMin)) * plotW;
    const toSy = (y) => pad.top + ((yHi - y) / (yHi - yLo)) * plotH;

    // 1. 网格与坐标轴
    ctx.save();
    ctx.strokeStyle = "#eef2f7";
    ctx.lineWidth = 1;
    const tStep = 1;
    for (let t = mvtState.tMin; t <= mvtState.tMax + 1e-6; t += tStep) {
      const sx = toSx(t);
      ctx.beginPath();
      ctx.moveTo(sx, pad.top);
      ctx.lineTo(sx, h - pad.bottom);
      ctx.stroke();
    }
    const yStep = niceStep(yHi - yLo, 6);
    const yStart = Math.ceil(yLo / yStep) * yStep;
    for (let y = yStart; y <= yHi; y += yStep) {
      const sy = toSy(y);
      ctx.beginPath();
      ctx.moveTo(pad.left, sy);
      ctx.lineTo(w - pad.right, sy);
      ctx.stroke();
    }

    // 高亮观测区间 [t1, t2] 阴影带
    const sx1 = toSx(mvtState.t1);
    const sx2 = toSx(mvtState.t2);
    ctx.fillStyle = "rgba(15, 118, 110, 0.07)";
    ctx.fillRect(sx1, pad.top, sx2 - sx1, plotH);

    // 边框轴线
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top);
    ctx.lineTo(pad.left, h - pad.bottom);
    ctx.lineTo(w - pad.right, h - pad.bottom);
    ctx.stroke();

    // 刻度标签
    ctx.fillStyle = "#475569";
    ctx.font = "11px Consolas, monospace";
    ctx.textAlign = "center";
    for (let t = mvtState.tMin; t <= mvtState.tMax + 1e-6; t += tStep) {
      ctx.fillText(t.toFixed(0), toSx(t), h - pad.bottom + 16);
    }
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let y = yStart; y <= yHi; y += yStep) {
      ctx.fillText(Number(y.toFixed(1)).toString(), pad.left - 8, toSy(y));
    }

    // 轴名称
    ctx.font = "bold 12px 'Microsoft YaHei', sans-serif";
    ctx.fillStyle = "#334155";
    ctx.textAlign = "center";
    ctx.fillText(p.unitX, pad.left + plotW * 0.5, h - 10);
    ctx.save();
    ctx.translate(16, pad.top + plotH * 0.5);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(p.unitY, 0, 0);
    ctx.restore();
    ctx.restore();

    // 2. 绘制生理曲线（自动在阶跃处断开）
    ctx.save();
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 3.2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    let penDown = false;
    const jumpThreshold = (yHi - yLo) * 0.14;
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      if (!Number.isFinite(pt.y)) {
        penDown = false;
        continue;
      }
      if (i > 0 && Number.isFinite(pts[i - 1].y) && Math.abs(pt.y - pts[i - 1].y) > jumpThreshold) {
        penDown = false;
      }
      const sx = toSx(pt.t);
      const sy = toSy(pt.y);
      if (!penDown) {
        ctx.moveTo(sx, sy);
        penDown = true;
      } else {
        ctx.lineTo(sx, sy);
      }
    }
    ctx.stroke();
    ctx.restore();

    // 3. 求解拉格朗日中值定理
    const sol = ME.solveLagrangeMVT(mvtState.fn, mvtState.t1, mvtState.t2);

    if (sol.valid) {
      const sy1 = toSy(sol.y1);
      const sy2 = toSy(sol.y2);

      // 端点垂直参考虚线
      ctx.save();
      ctx.strokeStyle = "rgba(2, 132, 199, 0.45)";
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(sx1, h - pad.bottom);
      ctx.lineTo(sx1, sy1);
      ctx.moveTo(sx2, h - pad.bottom);
      ctx.lineTo(sx2, sy2);
      ctx.stroke();
      ctx.restore();

      // 增量三角形 (Δt, Δy)
      ctx.save();
      ctx.strokeStyle = "rgba(2, 132, 199, 0.35)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(sx1, sy1);
      ctx.lineTo(sx2, sy1);
      ctx.lineTo(sx2, sy2);
      ctx.stroke();
      ctx.restore();

      // 区间弦（割线 — 平均变化率）
      ctx.save();
      ctx.strokeStyle = "#0284c7";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(sx1, sy1);
      ctx.lineTo(sx2, sy2);
      ctx.stroke();
      ctx.restore();

      // 端点圆点
      [
        { sx: sx1, sy: sy1, label: `t₁=${mvtState.t1.toFixed(1)}` },
        { sx: sx2, sy: sy2, label: `t₂=${mvtState.t2.toFixed(1)}` },
      ].forEach((ep) => {
        ctx.save();
        ctx.fillStyle = "#0284c7";
        ctx.beginPath();
        ctx.arc(ep.sx, ep.sy, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
        drawPillLabel(ctx, ep.label, ep.sx, h - pad.bottom - 14, "#0369a1", "#e0f2fe");
      });

      // 中值点 ξ 及其平行切线，或不可导/间断标记
      if (sol.applicable && sol.xis.length > 0) {
        sol.xis.forEach((item, idx) => {
          const xisx = toSx(item.xi);
          const xisy = toSy(item.y);

          // 垂直虚线
          ctx.save();
          ctx.strokeStyle = "rgba(225, 29, 72, 0.55)";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(xisx, h - pad.bottom);
          ctx.lineTo(xisx, xisy);
          ctx.stroke();
          ctx.restore();

          // 平行切线（长度横跨约 3.2 个时间单位）
          const halfSpan = Math.min(2.2, (mvtState.t2 - mvtState.t1) * 0.45);
          const ta = Math.max(mvtState.tMin, item.xi - halfSpan);
          const tb = Math.min(mvtState.tMax, item.xi + halfSpan);
          const ya = item.y + item.slope * (ta - item.xi);
          const yb = item.y + item.slope * (tb - item.xi);

          ctx.save();
          ctx.strokeStyle = "#e11d48";
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(toSx(ta), toSy(ya));
          ctx.lineTo(toSx(tb), toSy(yb));
          ctx.stroke();
          ctx.restore();

          // ξ 点高亮
          ctx.save();
          ctx.fillStyle = "#e11d48";
          ctx.beginPath();
          ctx.arc(xisx, xisy, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.restore();

          const tag = sol.xis.length > 1 ? `ξ${idx + 1} = ${item.xi.toFixed(2)}` : `ξ = ${item.xi.toFixed(2)}`;
          drawPillLabel(ctx, `${tag}（切线 ∥ 割线）`, xisx, xisy - 22, "#be123c", "#fff1f2");
        });
      } else if (!sol.applicable && sol.defectT !== null) {
        const dsx = toSx(sol.defectT);
        const dy = mvtState.fn(sol.defectT);
        const dsy = Number.isFinite(dy) ? toSy(dy) : pad.top + plotH * 0.5;

        ctx.save();
        ctx.strokeStyle = "#e11d48";
        ctx.lineWidth = 2.6;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(dsx, pad.top);
        ctx.lineTo(dsx, h - pad.bottom);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(dsx, dsy, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        const warnText =
          sol.defectType === "discontinuous"
            ? `t ≈ ${sol.defectT.toFixed(2)} 处间断突变（不连续）`
            : `t ≈ ${sol.defectT.toFixed(2)} 处尖点折角（不可导）`;
        drawPillLabel(ctx, warnText, dsx, Math.max(pad.top + 26, dsy - 28), "#be123c", "#fff1f2");
      }
    }

    updateMvtTelemetry(sol);
  }

  function updateMvtTelemetry(sol) {
    if (!sol || !sol.valid) {
      el.valMvtEnds.textContent = "—";
      el.valMvtAvg.textContent = "—";
      el.valMvtXi.textContent = "—";
      el.valMvtInst.textContent = "—";
      el.valMvtEst.textContent = "—";
      el.valMvtTrue.textContent = "—";
      return;
    }

    el.valMvtEnds.textContent = `${fmt(sol.y1, 1)} → ${fmt(sol.y2, 1)}`;
    el.valMvtAvg.textContent = fmt(sol.avgSlope, 3);

    if (!sol.applicable) {
      el.valMvtXi.textContent = "定理不适用";
      el.valMvtInst.textContent = "无平行切线";
      el.valMvtEst.textContent = "—";
      el.valMvtTrue.textContent = fmt(sol.y2, 2);

      el.mvtStatusPill.textContent =
        sol.defectType === "discontinuous"
          ? "条件失效：区间内存在间断点（不连续）"
          : "条件失效：区间内存在不可导尖点";
      el.mvtStatusPill.classList.add("warn");
      el.mvtConclusionBanner.classList.add("warn");
      el.mvtConclusionText.textContent = sol.reason;
      return;
    }

    el.mvtStatusPill.textContent = "定理条件满足：区间内连续且可导，切线严格平行于割线";
    el.mvtStatusPill.classList.remove("warn");
    el.mvtConclusionBanner.classList.remove("warn");

    const mainXi = sol.xis[0];
    if (mainXi) {
      const xiText =
        sol.xis.length > 1
          ? sol.xis.map((x) => x.xi.toFixed(2)).join(", ")
          : mainXi.xi.toFixed(3);
      const dt = mvtState.t2 - mvtState.t1;
      const est = sol.y1 + mainXi.slope * dt;
      const absErr = Math.abs(est - sol.y2);

      el.valMvtXi.textContent = xiText;
      el.valMvtInst.textContent = fmt(mainXi.slope, 3);
      el.valMvtEst.textContent = fmt(est, 2);
      el.valMvtTrue.textContent = `${fmt(sol.y2, 2)} (Δ=${absErr < 1e-4 ? "0" : absErr.toExponential(1)})`;

      el.mvtConclusionText.textContent = `在周期 [${mvtState.t1.toFixed(1)}, ${mvtState.t2.toFixed(1)}] 内，平均变化率为 ${fmt(sol.avgSlope, 3)}；在时刻 ξ = ${xiText} 处瞬时变化率 f'(ξ) = ${fmt(mainXi.slope, 3)} 严格等于平均变化率，增量公式 f(t₁)+f'(ξ)Δt = ${fmt(est, 2)} 精确还原真实值 ${fmt(sol.y2, 2)}！`;
    }
  }

  // =========================================================================
  // 动画控制（双模块通用）
  // =========================================================================
  function stopAutoPlay() {
    isPlaying = false;
    if (animRafId) cancelAnimationFrame(animRafId);
    animRafId = null;
    el.btnAutoPlay.classList.remove("playing");
    el.autoPlayIcon.textContent = "▶";
    el.autoPlayText.textContent = "动态演示";
  }

  function startAutoPlay() {
    isPlaying = true;
    animLastTs = performance.now();
    el.btnAutoPlay.classList.add("playing");
    el.autoPlayIcon.textContent = "⏸";
    el.autoPlayText.textContent = "暂停演示";

    function tick(now) {
      if (!isPlaying) return;
      const dtSec = Math.min(0.05, (now - animLastTs) / 1000);
      animLastTs = now;

      if (activeTab === "curvature") {
        const minV = curvState.mode === "explicit" ? curvState.xMin : curvState.tMin;
        const maxV = curvState.mode === "explicit" ? curvState.xMax : curvState.tMax;
        const speed = (maxV - minV) * 0.22;
        curvState.pt += curvState.animDir * speed * dtSec;
        if (curvState.pt >= maxV) {
          curvState.pt = maxV;
          curvState.animDir = -1;
        } else if (curvState.pt <= minV) {
          curvState.pt = minV;
          curvState.animDir = 1;
        }
        el.curvPtSlider.value = String(curvState.pt);
        el.curvPtNumber.value = curvState.pt.toFixed(2);
        renderCurvature();
      } else {
        mvtState.animPhase += dtSec * 0.75;
        const winWidth = 3.2;
        const center = 5.0 + 2.8 * Math.sin(mvtState.animPhase);
        const t1 = Math.max(0.2, Math.min(10 - winWidth - 0.2, center - winWidth * 0.5));
        const t2 = t1 + winWidth;
        mvtState.t1 = t1;
        mvtState.t2 = t2;
        el.mvtT1Slider.value = t1.toFixed(2);
        el.mvtT1Num.value = t1.toFixed(1);
        el.mvtT2Slider.value = t2.toFixed(2);
        el.mvtT2Num.value = t2.toFixed(1);
        renderMvt();
      }
      animRafId = requestAnimationFrame(tick);
    }

    animRafId = requestAnimationFrame(tick);
  }

  function switchTab(tab) {
    stopAutoPlay();
    activeTab = tab;
    el.tabCurvature.classList.toggle("active", tab === "curvature");
    el.tabMvt.classList.toggle("active", tab === "mvt");
    el.tabCurvature.setAttribute("aria-selected", String(tab === "curvature"));
    el.tabMvt.setAttribute("aria-selected", String(tab === "mvt"));
    el.panelCurvature.classList.toggle("hidden", tab !== "curvature");
    el.panelMvt.classList.toggle("hidden", tab !== "mvt");

    requestAnimationFrame(() => {
      if (tab === "curvature") renderCurvature();
      else renderMvt();
    });
  }

  // =========================================================================
  // 事件绑定
  // =========================================================================
  function bindEvents() {
    el.tabCurvature.addEventListener("click", () => switchTab("curvature"));
    el.tabMvt.addEventListener("click", () => switchTab("mvt"));

    el.btnAutoPlay.addEventListener("click", () => {
      if (isPlaying) stopAutoPlay();
      else startAutoPlay();
    });

    el.btnResetView.addEventListener("click", () => {
      stopAutoPlay();
      if (activeTab === "curvature") {
        loadCurvPreset(curvState.presetKey);
      } else {
        loadMvtPreset(mvtState.presetKey);
      }
    });

    // --- 模块一事件 ---
    document.querySelectorAll("[data-curv-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopAutoPlay();
        loadCurvPreset(btn.dataset.curvPreset);
      });
    });

    el.btnModeExplicit.addEventListener("click", () => {
      stopAutoPlay();
      setCurvMode("explicit");
      compileCurvatureExpressions();
      renderCurvature();
    });

    el.btnModeParam.addEventListener("click", () => {
      stopAutoPlay();
      setCurvMode("parametric");
      compileCurvatureExpressions();
      renderCurvature();
    });

    const applyExplicit = () => {
      stopAutoPlay();
      curvState.exprY = el.curvExprY.value.trim();
      if (compileCurvatureExpressions()) renderCurvature();
    };
    el.btnApplyCurv.addEventListener("click", applyExplicit);
    el.curvExprY.addEventListener("keydown", (e) => {
      if (e.key === "Enter") applyExplicit();
    });

    const applyParam = () => {
      stopAutoPlay();
      curvState.exprXt = el.curvExprXt.value.trim();
      curvState.exprYt = el.curvExprYt.value.trim();
      const tMin = parseFloat(el.paramTMin.value);
      const tMax = parseFloat(el.paramTMax.value);
      if (Number.isFinite(tMin) && Number.isFinite(tMax) && tMax > tMin) {
        curvState.tMin = tMin;
        curvState.tMax = tMax;
        syncCurvSliderRange(tMin, tMax, curvState.pt);
      }
      if (compileCurvatureExpressions()) renderCurvature();
    };
    el.btnApplyParam.addEventListener("click", applyParam);
    el.curvExprXt.addEventListener("keydown", (e) => {
      if (e.key === "Enter") applyParam();
    });
    el.curvExprYt.addEventListener("keydown", (e) => {
      if (e.key === "Enter") applyParam();
    });

    el.curvPtSlider.addEventListener("input", () => {
      stopAutoPlay();
      curvState.pt = parseFloat(el.curvPtSlider.value);
      el.curvPtNumber.value = curvState.pt.toFixed(2);
      renderCurvature();
    });

    el.curvPtNumber.addEventListener("change", () => {
      stopAutoPlay();
      const v = parseFloat(el.curvPtNumber.value);
      if (!Number.isFinite(v)) return;
      curvState.pt = v;
      el.curvPtSlider.value = String(v);
      renderCurvature();
    });

    el.chkHeatmap.addEventListener("change", () => {
      curvState.showHeatmap = el.chkHeatmap.checked;
      renderCurvature();
    });
    el.chkOscCircle.addEventListener("change", () => {
      curvState.showOscCircle = el.chkOscCircle.checked;
      renderCurvature();
    });
    el.chkTangentNormal.addEventListener("change", () => {
      curvState.showTangentNormal = el.chkTangentNormal.checked;
      renderCurvature();
    });
    el.chkEvolute.addEventListener("change", () => {
      curvState.showEvolute = el.chkEvolute.checked;
      renderCurvature();
    });

    // 画布拖拽平移、滚轮缩放、点击定位
    el.curvCanvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.12 : 0.89;
      curvState.view.span = Math.max(1.5, Math.min(45, curvState.view.span * factor));
      renderCurvature();
    });

    el.curvCanvas.addEventListener("mousedown", (e) => {
      curvState.dragging = true;
      curvState.dragMoved = false;
      curvState.dragStart = {
        x: e.clientX,
        y: e.clientY,
        cx: curvState.view.cx,
        cy: curvState.view.cy,
      };
    });

    window.addEventListener("mousemove", (e) => {
      if (!curvState.dragging) return;
      const dx = e.clientX - curvState.dragStart.x;
      const dy = e.clientY - curvState.dragStart.y;
      if (Math.hypot(dx, dy) > 4) curvState.dragMoved = true;
      const rect = el.curvCanvas.getBoundingClientRect();
      const scale = Math.min(rect.width, rect.height) / curvState.view.span;
      curvState.view.cx = curvState.dragStart.cx - dx / scale;
      curvState.view.cy = curvState.dragStart.cy + dy / scale;
      renderCurvature();
    });

    window.addEventListener("mouseup", (e) => {
      if (!curvState.dragging) return;
      const wasClick = !curvState.dragMoved;
      curvState.dragging = false;
      if (wasClick && curvState.mode === "explicit") {
        const rect = el.curvCanvas.getBoundingClientRect();
        const tf = getCurvTransform(rect.width, rect.height);
        const wx = tf.toWx(e.clientX - rect.left);
        if (wx >= curvState.xMin && wx <= curvState.xMax) {
          stopAutoPlay();
          curvState.pt = wx;
          el.curvPtSlider.value = String(wx);
          el.curvPtNumber.value = wx.toFixed(2);
          renderCurvature();
        }
      }
    });

    // --- 模块二事件 ---
    document.querySelectorAll("[data-mvt-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopAutoPlay();
        loadMvtPreset(btn.dataset.mvtPreset);
      });
    });

    const applyCustomMvt = () => {
      stopAutoPlay();
      mvtState.customExpr = el.mvtCustomExpr.value.trim();
      if (rebuildMvtFn()) renderMvt();
    };
    el.btnApplyMvtCustom.addEventListener("click", applyCustomMvt);
    el.mvtCustomExpr.addEventListener("keydown", (e) => {
      if (e.key === "Enter") applyCustomMvt();
    });

    const syncA = (val) => {
      stopAutoPlay();
      const v = parseFloat(val);
      if (!Number.isFinite(v)) return;
      mvtState.A = v;
      el.mvtANum.value = v;
      el.mvtASlider.value = v;
      rebuildMvtFn();
      renderMvt();
    };
    el.mvtASlider.addEventListener("input", () => syncA(el.mvtASlider.value));
    el.mvtANum.addEventListener("change", () => syncA(el.mvtANum.value));

    const syncK = (val) => {
      stopAutoPlay();
      const v = parseFloat(val);
      if (!Number.isFinite(v)) return;
      mvtState.k = v;
      el.mvtKNum.value = v;
      el.mvtKSlider.value = v;
      rebuildMvtFn();
      renderMvt();
    };
    el.mvtKSlider.addEventListener("input", () => syncK(el.mvtKSlider.value));
    el.mvtKNum.addEventListener("change", () => syncK(el.mvtKNum.value));

    const syncT1 = (val) => {
      stopAutoPlay();
      let v = parseFloat(val);
      if (!Number.isFinite(v)) return;
      v = Math.max(0, Math.min(mvtState.t2 - 0.3, v));
      mvtState.t1 = v;
      el.mvtT1Slider.value = v.toFixed(2);
      el.mvtT1Num.value = v.toFixed(1);
      renderMvt();
    };
    el.mvtT1Slider.addEventListener("input", () => syncT1(el.mvtT1Slider.value));
    el.mvtT1Num.addEventListener("change", () => syncT1(el.mvtT1Num.value));

    const syncT2 = (val) => {
      stopAutoPlay();
      let v = parseFloat(val);
      if (!Number.isFinite(v)) return;
      v = Math.min(10, Math.max(mvtState.t1 + 0.3, v));
      mvtState.t2 = v;
      el.mvtT2Slider.value = v.toFixed(2);
      el.mvtT2Num.value = v.toFixed(1);
      renderMvt();
    };
    el.mvtT2Slider.addEventListener("input", () => syncT2(el.mvtT2Slider.value));
    el.mvtT2Num.addEventListener("change", () => syncT2(el.mvtT2Num.value));

    document.querySelectorAll("[data-win]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopAutoPlay();
        const [a, b] = btn.dataset.win.split(",").map(Number);
        mvtState.t1 = a;
        mvtState.t2 = b;
        el.mvtT1Slider.value = a;
        el.mvtT1Num.value = a.toFixed(1);
        el.mvtT2Slider.value = b;
        el.mvtT2Num.value = b.toFixed(1);
        renderMvt();
      });
    });

    window.addEventListener("resize", () => {
      if (activeTab === "curvature") renderCurvature();
      else renderMvt();
    });
  }

  // =========================================================================
  // 启动初始化
  // =========================================================================
  bindEvents();
  loadCurvPreset("spine");
  loadMvtPreset("rehab");

  // 暴露便捷调试/演示接口
  window.__LAB__ = {
    switchTab,
    loadCurvPreset,
    loadMvtPreset,
    startAutoPlay,
    stopAutoPlay,
    renderCurvature,
    renderMvt,
  };
})();
