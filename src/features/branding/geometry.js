// Draws the NC mark from its settings. 100 units = the height of the N. Everything is
// built upright, as lines and cubic curves, and slanted at the end.
(function (root) {
  const H = 100
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
  const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]

  // A circular arc as cubic curves, 45 degrees at most each.
  function arc(c, r, a0, a1) {
    const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 4) - 1e-6)), out = []
    const d = (a1 - a0) / n, k = 4 / 3 * Math.tan(d / 4) * r
    for (let i = 0; i < n; i++) {
      const a = a0 + d * i, b = a + d
      out.push(['C', c[0] + r * Math.cos(a) - k * Math.sin(a), c[1] + r * Math.sin(a) + k * Math.cos(a),
        c[0] + r * Math.cos(b) + k * Math.sin(b), c[1] + r * Math.sin(b) - k * Math.cos(b),
        c[0] + r * Math.cos(b), c[1] + r * Math.sin(b)])
    }
    return out
  }
  const turn = (c, p, q) => { // the short way round from p to q
    const a = Math.atan2(p[1] - c[1], p[0] - c[0]); let b = Math.atan2(q[1] - c[1], q[0] - c[0])
    while (b - a > Math.PI) b -= 2 * Math.PI
    while (b - a < -Math.PI) b += 2 * Math.PI
    return arc(c, Math.hypot(p[0] - c[0], p[1] - c[1]), a, b)
  }

  // Of an outline [x, y, …]: the length of the edge after each corner, and half of its angle.
  function edges(pts) {
    const n = pts.length, at = i => pts[(i + n) % n]
    const len = pts.map((p, i) => Math.hypot(at(i + 1)[0] - p[0], at(i + 1)[1] - p[1]))
    const half = pts.map((p, i) => {
      const a = at(i - 1), b = at(i + 1), u = Math.atan2(a[1] - p[1], a[0] - p[0]), v = Math.atan2(b[1] - p[1], b[0] - p[0])
      let d = Math.abs(u - v); if (d > Math.PI) d = 2 * Math.PI - d
      return d / 2
    })
    return { n, at, len, half }
  }
  // Rounds every corner [x, y, radius]; radii shrink together where an edge is too short.
  function corners(pts) {
    const { n, at, len, half } = edges(pts)
    const t = pts.map((p, i) => half[i] > 1.565 || half[i] < .01 ? 0 : Math.max(0, p[2] || 0) / Math.tan(half[i]))
    const scale = pts.map(() => 1)
    pts.forEach((_, i) => {
      const s = t[i] + t[(i + 1) % n]
      if (s > len[i] && s > 0) { const k = len[i] / s, j = (i + 1) % n; scale[i] = Math.min(scale[i], k); scale[j] = Math.min(scale[j], k) }
    })
    return pts.map((p, i) => {
      const d = t[i] * scale[i]
      if (!(d >= .01)) return [['L', p[0], p[1]]]
      const a = at(i - 1), b = at(i + 1)
      const s = lerp(p, a, d / len[(i - 1 + n) % n]), e = lerp(p, b, d / len[i])
      const m = lerp(s, e, .5), hm = Math.hypot(m[0] - p[0], m[1] - p[1]), hc = d / Math.cos(half[i])
      if (hm < 1e-6) return [['L', p[0], p[1]]]
      const c = [p[0] + (m[0] - p[0]) * hc / hm, p[1] + (m[1] - p[1]) * hc / hm]
      return [['L', ...s], ...turn(c, s, e)]
    })
  }

  // A nut-shaped hole, 2 units tall with its back at x = 0, from the top of the mouth round
  // the back to the bottom. mouth 1 leaves it fully open, less closes the front over it.
  function nut(n, flat, mouth) {
    const step = 2 * Math.PI / n, a0 = Math.PI + (flat ? step / 2 : 0)
    let v = Array.from({ length: n }, (_, i) => [Math.cos(a0 + i * step), Math.sin(a0 + i * step)])
    const tall = Math.max(...v.map(p => p[1])), back = Math.min(...v.map(p => p[0]))
    v = v.map(([x, y]) => [(x - back) / tall, y / tall])
    const mid = -back / tall, near = 1e-6
    const left = v.filter(p => p[0] < mid - near || (p[0] < mid + near && Math.abs(p[1]) > near)).sort((a, b) => a[1] - b[1] || b[0] - a[0])
    if (mouth > .995) return left
    const right = v.filter(p => p[0] > mid + near && p[1] < -near).sort((a, b) => a[1] - b[1]), front = []
    let last = left[0], hit = null
    for (const p of [...right, [Math.max(...v.map(q => q[0])), 0]]) {
      if (p[1] >= -mouth) { const t = (-mouth - last[1]) / (p[1] - last[1]); hit = [last[0] + (p[0] - last[0]) * t, -mouth]; break }
      front.push(p); last = p
    }
    const upper = [...front, hit].reverse()
    return [...upper, ...left, ...upper.map(([x, y]) => [x, -y]).reverse()]
  }

  // An open-end wrench head: a round back, a slot with parallel edges and two jaws that narrow
  // towards their tips. Drawn with the slot pointing right (u along it, v down) around the
  // centre of the back, then turned by the tilt. The back's radius R is solved so that the
  // head is exactly as tall as asked, whatever the tilt and the jaws do.
  const JAW = .88 // how far the jaws of a real wrench reach past the centre, in radii
  function head(s, x0, top, Hc) {
    const th = s.hTilt * Math.PI / 180, co = Math.cos(th), si = Math.sin(th), spin = (u, v) => [u * co - v * si, u * si + v * co]
    const shape = R => {
      const g = clamp(s.hLock ? R - s.stroke : s.hOpen / 2, 5, R - 8), d = clamp(R - s.hBack, -R * .6, R - 8)
      const soft = s.hSoft / 100 * g
      const throat = s.hInside === 'square' ? [[-d, -g, soft], [-d, g, soft]]
        : s.hInside === 'hexagon' || s.hInside === 'octagon' ? nut(s.hInside === 'hexagon' ? 6 : 8, s.hFlat, 1).map(([x, y]) => [-d + x * g, y * g, soft]) : null
      const e = s.hRound / 100 * g, deep = throat ? Math.max(throat[0][0], -d) : -d + e
      const jaw = (more, full, nose, tip) => {
        const n = Math.min(nose, R - g - 3), L = Math.max(JAW * R + more, deep + 6), a = L / Math.sqrt(1 - ((g + n) / R) ** 2), f = Math.asin((g + n) / R)
        const k = 4 / 3 * Math.tan((Math.PI / 2 - f) / 4) * full / 100, out = [a * Math.sin(f), R * Math.cos(f)], len = Math.hypot(...out)
        const r = tip / 100 * n / (1 + Math.tan((Math.PI / 2 - Math.atan2(out[1], out[0])) / 2))
        return { L, a, k, out, back: [L - out[0] / len * 12, -g - n - out[1] / len * 12], end: [L, -g - n], in: [L, -g], r, len, n }
      }
      const U = jaw(s.hUp, s.hFull, s.hNose, s.hTip), D = s.hTwin ? jaw(s.hLow, s.hFull, s.hNose, s.hTip) : jaw(s.hLow, s.kFull, s.kNose, s.kTip), low = ([x, y]) => [x, -y]
      const pts = [[...U.back, 0], [...U.end, U.r], [...U.in, U.r], ...(throat || [[-d + e, -g, 0], [-d + e, g, 0]]), [...low(D.in), D.r], [...low(D.end), D.r], [...low(D.back), 0]]
      const c = corners(pts), N = pts.length, start = seg => seg[0].slice(-2)
      const S = start(c[1]), T = c[N - 2][c[N - 2].length - 1].slice(-2)
      const trim = (J, p) => 1 - Math.min(.6, Math.hypot(p[0] - J.end[0], Math.abs(p[1]) + J.end[1]) / (J.k * J.len * 3 || 1))
      const hu = J => J.k * trim(J, J === U ? S : T)
      const front = [['C', U.a * U.k, -R, S[0] - U.out[0] * hu(U), S[1] - U.out[1] * hu(U), ...S], ...c[1].slice(1), ...c[2]]
      if (throat) front.push(...c.slice(3, N - 3).flat())
      else { const q = .5523; front.push(['L', -d + e, -g], ...(e > .2 ? [['C', -d + e - e * q, -g, -d, -g * q, -d, 0], ['C', -d, g * q, -d + e - e * q, g, -d + e, g]] : [['L', -d, g]])) }
      front.push(...c[N - 3], ...c[N - 2], ['C', T[0] - D.out[0] * hu(D), T[1] + D.out[1] * hu(D), D.a * D.k, R, 0, R])
      return { R, g, d, U, D, front, deep }
    }
    let R = Hc / 2, h, b
    for (let i = 0; i < 80; i++) {
      h = shape(R); b = bounds(map([['M', 0, -R], ...h.front, ...arc([0, 0], R, Math.PI / 2, Math.PI * 1.5)], spin))
      if (Math.abs(b.h - Hc) < 1e-5) break
      R *= Hc / b.h
    }
    // A head that stays round is worked out as it looks after the slant, then handed back upright.
    const k = s.hLean ? 0 : Math.tan(s.slant * Math.PI / 180), cy = top - b.y, cx = x0 + R * Math.sqrt(1 + k * k) - k * cy, up = (x, y) => [x + k * y, y]
    const put = (u, v) => { const [x, y] = spin(u, v); return up(cx + x, cy + y) }
    const back = arc([cx, cy], R, Math.PI / 2 + th, Math.PI * 1.5 + th), box = bounds(map([['M', 0, -R], ...h.front, ...arc([0, 0], R, Math.PI / 2, Math.PI * 1.5)], put))
    const at = (x, y) => [cx + x, cy + y]
    return { ...h, th, k, up, cx, cy, put, top: at(...spin(0, -R)), low: at(...spin(0, R)), front: map(h.front, put), back: map(back, up), from: put(0, -R), to: put(0, R), left: box.x, right: box.x + box.w }
  }

  const BEND = 34, PIT = .22 // the largest bend, and how much of the space inside the N a round corner takes
  function mark(s) {
    const w = s.stroke, over = 5.7, diag = w * s.diag / 100
    const inner = Math.max(s.nInner, over + (diag - over) / .88)
    // The first stroke can lean on its own, as thick as before: its top stays where it was and
    // its foot steps out by `kick`. The N begins where that stroke reaches furthest left.
    const lean1 = Math.tan((s.nTilt || 0) * Math.PI / 180), wide = w * Math.sqrt(1 + lean1 * lean1), kick = H * lean1
    let x1 = kick, Nw = x1 + 2 * w + inner
    const q = clamp((diag - over) / (inner - over), .05, .9), yP = H / (1 + q), m = (inner - over) / yP
    const fork = (wide - w + m * (H - yP)) / (m + lean1) // how high the first stroke and the diagonal part
    const sh = w + over, bend = s.bend, end = clamp(s.nDrop, 0, yP - w * .5 - 4)
    const cap = s.nEnd / 100 * w / 2, foot = s.nFoot / 100 * w / 2
    // Clockwise from the bottom right of the N. A round N is worked out as it looks after the
    // slant, then handed back upright, so that its ends and bends are true circles.
    const tilt = s.nRound ? Math.tan(s.slant * Math.PI / 180) : 0
    const P = [[Nw, H, bend], [Nw - sh, H, bend * 1.24], [x1 + wide - lean1 * fork, fork, 0], [x1 - kick + wide, H, foot], [x1 - kick, H, foot],
      [x1, 0, bend], [x1 + sh, 0, bend * 1.24], [Nw - w, yP, 0], [Nw - w, end, cap], [Nw, end, cap]].map(([x, y, r]) => [x - tilt * y, y, r])
    const { len, half } = edges(P), reach = i => P[i][2] / Math.tan(half[i])
    // At full, one circle touches the short edge of an end or a bend and the sides next to it.
    if (s.nRound) for (const [i, much] of [[0, bend / BEND], [3, s.nFoot / 100], [5, bend / BEND], [8, s.nEnd / 100]]) P[i][2] = P[i + 1][2] = Math.min(1, much) * len[i] / (1 / Math.tan(half[i]) + 1 / Math.tan(half[i + 1]))
    // At full, an inside corner fills PIT of its space, or less where the ends need the room.
    for (const i of [2, 7]) P[i][2] = Math.max(0, Math.min((s.nIn || 0) / 100 * PIT * yP / (1 / Math.sin(half[i]) - 1), Math.tan(half[i]) * Math.min(len[i - 1] - reach(i - 1), len[i] - reach(i + 1))))
    let N = corners(P).map(c => map(c, (x, y) => [x + tilt * y, y]))
    if (lean1) { const left = bounds(N.flat()).x; x1 -= left; Nw -= left; for (const p of P) p[0] -= left; N = N.map(c => map(c, (x, y) => [x - left, y])) }
    const lastY = c => c[c.length - 1].slice(-1)[0], leg = y => [x1 - lean1 * y, x1 + wide - lean1 * y]
    const pits = [2, 7].map(i => { const m = lerp(N[i][0].slice(-2), N[i][N[i].length - 1].slice(-2), .5); return lerp([P[i][0] + tilt * P[i][1], P[i][1]], m, 1 / (1 + Math.sin(half[i]))) })

    const cw = s.lock ? w : s.cStroke, back = s.lock ? w : s.cBack
    const Hc = s.sameH ? H : s.cHeight, top = (H - Hc) / 2, bot = H - top, mid = H / 2
    const x0 = Nw + s.gap, arm = Math.min(cw, Hc / 2 - 3), open = Hc / 2 - arm
    const xe = x0 + Math.max(s.cWidth, back + 10), up = s.cUpper, low = s.cLower
    // Each arm: how far its end moves, the angles of its end and edges, its corners.
    const deg = a => Math.tan(a * Math.PI / 180)
    const armOf = (move, cut, outer, inner, edge, under) => {
      const ro = outer / 100 * arm
      const tip = Math.min(ro / Math.tan((Math.PI / 2 - Math.atan(2 * cut / arm)) / 2), Math.hypot(arm, 2 * cut))
      return { x: xe + move, cut, ro, ri: inner / 100 * arm, edge, under, room: xe + move + cut - tip - x0 - (edge ? 8 : 0) }
    }
    const U = armOf(up, s.cCut, s.cOuter, s.cInner, s.cEdge, s.cUnder)
    const D = s.twin ? armOf(low, s.cCut, s.cOuter, s.cInner, s.cEdge, s.cUnder) : armOf(low, s.lCut, s.lOuter, s.lInner, s.lEdge, s.lUnder)
    // The round back gives way when an arm is too short to hold it and its own rounded end.
    const rb = Math.max(0, Math.min(s.cBackRound / 100 * Hc / 2, U.room, D.room))
    const soft = s.inSoft / 100 * open
    const vx = x0 + back, lean = s.inUp ? Math.tan(s.slant * Math.PI / 180) : 0, level = lean * open
    let inside, lip = arm // lip: how thick the arm is where the opening starts
    // Keeps an inside corner from cutting through the round back.
    const safe = (x, y) => {
      const R = Math.max(0, rb - Math.min(arm, back) * (s.inside === 'square' ? .5 : .85)), dy = y < mid ? top + rb - y : y - (bot - rb)
      return dy <= 0 ? x : Math.max(x, x0 + rb - Math.sqrt(Math.max(0, R * R - dy * dy)))
    }
    if (s.inside === 'wrench') inside = [[safe(vx + s.inPoint - level, top + arm), top + arm, soft], [vx, mid, soft], [safe(vx + s.inPoint + level, bot - arm), bot - arm, soft]]
    else if (s.inside === 'round') inside = [[vx, top + arm, open], [vx, bot - arm, open]]
    else if (s.inside === 'hexagon' || s.inside === 'octagon') {
      const g = nut(s.inside === 'hexagon' ? 6 : 8, s.inFlat, s.inMouth / 100)
      const put = g.map(([x, y]) => [vx + x * open * s.inWide / 100 + y * open * lean, mid + y * open])
      const push = Math.max(0, ...put.map(([x, y]) => safe(x, y) - x))
      inside = put.map(([x, y]) => [x + push, y, soft]); lip = inside[0][1] - top
    }
    else inside = [[safe(vx, top + arm), top + arm, soft], [safe(vx, bot - arm), bot - arm, soft]]
    const far = Math.max(...inside.map(p => p[0])) + 2
    const X = v => Math.max(v, far)
    // An arm's corners, measured down from its own edge of the C: a soft break in the
    // outer edge where its angle starts, then the two corners of the end.
    const tipOf = (A, from) => {
      const xo = X(A.x + A.cut), xi = X(A.x - A.cut), start = x0 + rb, turnBy = Math.abs(A.edge) * Math.PI / 360
      const ease = A.edge ? Math.max(0, Math.min(14, (xo - start) * .4)) : 0, sx = start + ease
      const yi = clamp(lip + deg(A.under) * (xi - from), 3, Hc / 2 - 1.5)
      const yo = Math.min(deg(A.edge) * Math.max(0, xo - sx), yi - 2)
      return [...(ease > .5 ? [[sx, 0, ease / Math.tan(turnBy)]] : []), [xo, yo, A.ro], [xi, yi, A.ri]]
    }
    const upper = tipOf(U, inside[0][0]).map(([x, y, r]) => [x, top + y, r])
    const lower = tipOf(D, inside[inside.length - 1][0]).map(([x, y, r]) => [x, bot - y, r]).reverse()
    const pts = [[x0, top, rb], ...upper, ...inside, ...lower, [x0, bot, rb]]
    const C = corners(pts)
    const rBack = C[0].length > 1 ? C[0][C[0].length - 1][C[0][C[0].length - 1].length - 2] - x0 : 0
    const flat = a => a.flat(), W = s.cForm === 'wrench' ? head(s, x0, top, Hc) : null
    // The back of the C, where the connector lands: its radius, the centres of its two halves
    // and the outline in front of it, from the top round the opening to the bottom.
    const V = W ? { r: W.R, up: [W.cx, W.cy], dn: [W.cx, W.cy], front: W.front }
      : { r: rBack, up: [x0 + rBack, top + rBack], dn: [x0 + rBack, bot - rBack], from: [x0 + rBack, top], to: [x0 + rBack, bot], front: flat(C.slice(1, -1)) }

    // The connector, with a soft corner where it meets each letter.
    // It can only land on the back: a wrench's back ends where its jaws begin.
    const roof = !W ? top : W.th < 0 ? W.top[1] : W.cy - W.R, floor = !W ? bot : W.th > 0 ? W.low[1] : W.cy + W.R
    const nTop = s.nRound ? lastY(N[9]) : end + cap, nBot = N[0][0][2], hi = Math.max(nTop, roof + 2), lo = Math.min(nBot, floor - 2)
    const t = Math.max(0, Math.min(s.linkH, lo - hi))
    const cy = clamp(mid + s.linkY, hi + t / 2, lo - t / 2)
    const yt = cy - t / 2, yb = cy + t / 2
    const lift = W ? W.k : 0, stand = a => W ? map(a, W.up) : a
    const meet = (y, dir, r) => { // dir -1 above the connector, 1 below it
      const [bx, ac] = dir < 0 ? V.up : V.dn, f = y + dir * r
      const past = dir < 0 ? ac - f : f - ac
      if (past <= 0 && !W) return { px: x0 - r, q: [x0, f], f, arc: false }
      const dy = Math.min(Math.abs(past), V.r + r - .01), px = bx - Math.sqrt((V.r + r) ** 2 - dy * dy), k = V.r / (V.r + r || 1)
      return { px, q: [bx + (px - bx) * k, ac + (f - ac) * k], f, arc: true }
    }
    const fit = (y, dir) => {
      let r = Math.min(s.linkR, dir < 0 ? yt - nTop : nBot - yb, dir < 0 ? yt - roof - .5 : floor - .5 - yb)
      r = Math.max(0, r)
      while (r > 0 && meet(y, dir, r).px + lift * y < Nw + r) r = Math.max(0, r - .1)
      return { r, ...meet(y, dir, r) }
    }
    let paths, land = null
    if (t < .5) paths = [close([...flat(N)]), close(W ? [['L', ...W.from], ...W.front, ...W.back] : [...flat(C)])]
    else {
      const A = fit(yt, -1), B = fit(yb, 1), out = [...flat(N)]
      if (W) land = [W.up(...A.q), W.up(...B.q)]
      out.push(['L', Nw, yt - A.r]); if (A.r) out.push(...turn([Nw + A.r, yt - A.r], [Nw, yt - A.r], [Nw + A.r, yt]))
      out.push(...stand([['L', A.px, yt], ...(A.r ? turn([A.px, A.f], [A.px, yt], A.q) : [])]))
      if (W) out.push(...stand(turn(V.up, A.q, W.top)), ...V.front, ...stand(turn(V.dn, W.low, B.q)))
      else {
        if (V.r) { if (!A.arc) out.push(['L', x0, V.up[1]]); out.push(...turn(V.up, A.arc ? A.q : [x0, V.up[1]], V.from)) } else out.push(['L', x0, top])
        out.push(...V.front)
        if (V.r) { out.push(['L', ...V.to], ...turn(V.dn, V.to, B.arc ? B.q : [x0, V.dn[1]])); if (!B.arc) out.push(['L', ...B.q]) } else out.push(['L', x0, bot], ['L', ...B.q])
      }
      if (B.r) out.push(...stand(turn([B.px, B.f], B.q, [B.px, yb]))); else if (W) out.push(...stand([['L', B.px, yb]]))
      out.push(['L', Nw + B.r, yb]); if (B.r) out.push(...turn([Nw + B.r, yb + B.r], [Nw + B.r, yb], [Nw, yb + B.r]))
      paths = [close(out)]
    }
    const place = (a, y, f) => a.map(p => [p[0], f(p[1]), p[2]])
    // The first stroke measured straight across, near its foot.
    const drop = w * lean1 / Math.sqrt(1 + lean1 * lean1), y0 = 88 - Math.max(0, drop) / 2, across = [[leg(y0)[0], y0], [leg(y0)[0] + w * w / wide, y0 + drop]]
    const ofN = { Nw, w, sh, yP, end, cap: nTop - end, bend, foot: H - lastY(N[4]), pits, x1, leg, across, fork: [leg(fork)[1], fork] }
    if (W) {
      const { g, d, U, D, put, front } = W, tip = (J, side) => [[...put(J.L, side * (g + J.n)), J.r], [...put(J.L, side * g), J.r]]
      return { at: { ...ofN, x0, xe: W.right, vx: put(-d, 0)[0], back: s.hBack, rb: W.R, top, bot, mid, open: g, lip: W.R - g, arm: W.R - g, yt, yb, t, r: s.linkR,
        inside: [put(-d, -g), put(-d, 0), put(-d, g)], up: tip(U, -1), low: tip(D, 1).reverse(), head: W, land, edges: [[['M', ...W.from], front[0]], [['M', ...front[front.length - 2].slice(-2)], front[front.length - 1]]] },
        path: paths.flat(), width: W.right, Nw, x0, w, across, top, bot, yt, yb, t, yMid: cy, open: g,
        marks: [[put(0, -W.R), put(0, -g), W.R - g], [put(-W.R, 0), put(-d, 0), W.R - d], [put(U.L * .55, -g), put(U.L * .55, g), 2 * g, 1]] }
    }
    return { at: { ...ofN, x0, xe, vx, back, rb, top, bot, mid, open, lip, arm, yt, yb, t, r: s.linkR, inside,
      up: place(tipOf(U, inside[0][0]), 0, y => top + y).slice(-2), low: place(tipOf(D, inside[inside.length - 1][0]), 0, y => bot - y).slice(-2).reverse() },
      path: paths.flat(), width: Math.max(X(U.x + U.cut), X(U.x - U.cut), X(D.x + D.cut), X(D.x - D.cut)), upFlat: !U.edge && !U.under, lowFlat: !D.edge && !D.under, Nw, x0, w, across, arm: lip, top, bot, yt, yb, t, yMid: cy, armX: Math.max(far, (far + xe + Math.min(up, low, 0)) / 2), open }
  }
  // Where a control acts, in upright units. solid: areas of the letters, empty: areas around
  // them, lines: edges and distances, dots: corners.
  function where(id, a) {
    const box = (x, y, X, Y) => `M${x} ${y}H${X}V${Y}H${x}Z`, line = (...p) => 'M' + p.map(q => q[0] + ' ' + q[1]).join('L')
    const { Nw, w, sh, yP, x0, xe, top, bot, mid, open, inside, up, low, x1, leg, H = 100 } = a, far = Math.max(...inside.map(p => p[0]))
    const endX = Math.max(up[0][0], up[1][0], low[0][0], low[1][0]) + 1, first = inside[0], last = inside[inside.length - 1]
    const N = box(-1, -1, Nw, H + 1), C = box(a.head ? a.head.left - 1 : x0, Math.min(top, up[0][1]) - 1, endX, Math.max(bot, low[0][1]) + 1)
    const mouthEnd = Math.min(up[1][0], low[1][0]), hole = box(x0 + (a.vx - x0) / 2, mid - open - 1 - a.arm / 3, mouthEnd, mid + open + 1 + a.arm / 3)
    const armUp = box(Math.min(far, up[1][0] - 8), top - 20, endX, mid), armLow = box(Math.min(far, low[1][0] - 8), mid, endX, bot + 20)
    const start = x0 + a.rb, link = box(Nw, a.yt, x0 + Math.max(1, a.rb - Math.sqrt(Math.max(0, a.rb ** 2 - (a.t / 2) ** 2))), a.yb)
    const arms = { solid: [armUp, armLow] }, opening = { empty: [hole] }
    // A corner marker sits on the rounded corner, not on the sharp point it was cut from.
    const on = (p, q) => { const c = [Math.max(p[0], q[0]) - a.arm / 2, (p[1] + q[1]) / 2]; return lerp(p, c, .58 * p[2] / a.arm) }
    const part = {
      stroke: { lines: [line(...a.across), line([Nw - w, 40], [Nw, 40]), line([Math.max(far, start), top], [Math.max(far, start), top + a.arm]), line([Math.max(far, start), bot - a.arm], [Math.max(far, start), bot]), line([x0, mid], [a.vx, mid])], solid: [N, C], faint: 1 },
      slant: { solid: [N, C], faint: 1, lines: [line([leg(0)[0], 0], [leg(H)[0], H]), line([Nw, a.end], [Nw, a.yt])] },
      nTilt: { solid: [line([leg(-1)[0] - 1, -1], [leg(-1)[1], -1], [leg(H + 1)[1], H + 1], [leg(H + 1)[0] - 1, H + 1]) + 'Z'], faint: 1, lines: [line([leg(0)[0], 0], [leg(H)[0], H])] },
      nEnd: { solid: [box(Nw - w, a.end - 1, Nw, a.end + Math.max(a.cap, w * .35))] },
      nDrop: { solid: [box(Nw - w, a.end - 1, Nw, a.end + w * .6)], lines: a.end > .5 ? [line([Nw - w / 2, 0], [Nw - w / 2, a.end]), line([Nw - w, 0], [Nw, 0])] : [line([Nw - w, a.end], [Nw, a.end])] },
      nFoot: { solid: [box(-1, H - Math.max(a.foot, w * .3), Math.max(leg(H)[1], leg(H - Math.max(a.foot, w * .3))[1]), H + 1)] },
      bend: { solid: [box(-1, -1, x1 + sh + a.bend * .7 + 3, Math.max(8, a.bend * 1.1)), box(Nw - sh - a.bend * .7 - 3, H - Math.max(8, a.bend * 1.1), Nw, H + 1)] },
      nIn: { dots: a.pits },
      nInner: { empty: [box(Math.min(x1 + w, leg(H)[1]), 0, Nw - w, H)] },
      diag: { solid: [`M${x1 + sh} 0L${Nw - w} ${yP}L${Nw - sh} ${H}L${a.fork.join(' ')}Z`] },
      gap: { over: [box(Nw, 0, x0, H)] },
      linkH: { over: a.t < .5 ? [box(Nw, mid - 2, x0, mid + 2)] : [], solid: [link], lines: [line([(Nw + x0) / 2, a.yt], [(Nw + x0) / 2, a.yb])] },
      linkR: { dots: [[Nw, a.yt], [Nw, a.yb], [x0 + a.rb - Math.sqrt(Math.max(0, a.rb ** 2 - (a.t / 2) ** 2)), a.yt], [x0 + a.rb - Math.sqrt(Math.max(0, a.rb ** 2 - (a.t / 2) ** 2)), a.yb]] },
      cHeight: { solid: [C], faint: 1, lines: [line([x0, top], [endX, top]), line([x0, bot], [endX, bot])] },
      cWidth: { solid: [C], faint: 1, lines: [line([x0, bot + 6], [endX - 1, bot + 6]), line([x0, bot + 3], [x0, bot + 9]), line([endX - 1, bot + 3], [endX - 1, bot + 9])] },
      cBackRound: { solid: [box(x0 - 1, top - 1, x0 + Math.max(a.rb, 8), bot + 1)] },
      lock: { solid: [C] }, cStroke: arms, cBack: { solid: [box(x0 - 1, mid - open, Math.max(...inside.filter(p => Math.abs(p[1] - mid) < open).map(p => p[0]), a.vx), mid + open)] },
      inside: opening, inWide: opening, inPoint: opening, inFlat: opening, inUp: opening,
      inMouth: { empty: [hole], lines: [line(first, last)] }, inSoft: { dots: inside },
      cUpper: { solid: [armUp] }, cLower: { solid: [armLow] }, twin: arms,
      cEdge: { lines: [line([start, top], up[0])] }, lEdge: { lines: [line([start, bot], low[1])] },
      cUnder: { lines: [line(first, up[1])] }, lUnder: { lines: [line(last, low[0])] },
      cCut: { lines: [line(...up)] }, lCut: { lines: [line(...low)] },
      cOuter: { dots: [on(up[0], up[1])] }, cInner: { dots: [on(up[1], up[0])] }, lOuter: { dots: [on(low[1], low[0])] }, lInner: { dots: [on(low[0], low[1])] },
      ink: { solid: [N, C, link] }
    }
    part.linkY = part.linkH; part.sameH = part.cHeight
    part.nRound = { solid: [...part.nEnd.solid, ...part.nFoot.solid, ...part.bend.solid], dots: a.pits }
    if (a.head) {
      const { R, g, d, deep, U, D, put } = a.head, path = pts => line(...pts.map(p => put(...p))), area = (u, v, x, y) => path([[u, v], [x, v], [x, y], [u, y]]) + 'Z'
      const far = Math.max(U.L, D.L) + 3, near = Math.min(U.L, D.L), slot = { empty: [area(-d - 2, -g - 1, near, g + 1)] }, inside = { empty: [area(-d - 2, -g - 1, Math.max(deep, -d + 8), g + 1)] }
      const thick = [path([[0, -R], [0, -g]]), path([[0, g], [0, R]])], tips = [...a.up, ...a.low].map(p => p.slice(0, 2)), mid = (p, q) => lerp(p, q, .5)
      Object.assign(part, {
        cForm: { solid: [C] }, stroke: { lines: [line(...a.across), line([Nw - w, 40], [Nw, 40])], solid: [N], faint: 1 },
        hTilt: { solid: [C], faint: 1, lines: [path([[-R, 0], [far + 4, 0]])] }, hLean: { solid: [C], faint: 1, lines: [line([Nw, a.end], [Nw, a.yt]), path([[0, -R], [0, R]])] }, hOpen: { ...slot, lines: [path([[near * .55, -g], [near * .55, g]])] },
        hLock: { solid: [area(-6, -R - 1, 8, -g), area(-6, g, 8, R + 1)], lines: thick }, hBack: { solid: [area(-R - 1, -g, -d + 2, g)], lines: [path([[-R, 0], [-d, 0]])] },
        hInside: inside, hRound: inside, hSoft: inside, hFlat: inside,
        hUp: { solid: [area(deep, -R - 9, far, 0)] }, hLow: { solid: [area(deep, 0, far, R + 9)] }, hTwin: { solid: [area(deep, 0, far, R + 9)] },
        hFull: { lines: [text(a.edges[0])] }, kFull: { lines: [text(a.edges[1])] },
        hNose: { dots: [mid(tips[0], tips[1])] }, hTip: { dots: [mid(tips[0], tips[1])] }, kNose: { dots: [mid(tips[2], tips[3])] }, kTip: { dots: [mid(tips[2], tips[3])] },
        linkR: { dots: [[Nw, a.yt], [Nw, a.yb], ...(a.land || [])] }
      })
    }
    return part[id] || null
  }

  const close = p => { p[0] = ['M', ...p[0].slice(-2)]; p.push(['Z']); return p }

  const map = (path, fn) => path.map(c => { const o = [c[0]]; for (let i = 1; i < c.length; i += 2) o.push(...fn(c[i], c[i + 1])); return o })
  function bounds(path) {
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9, x = 0, y = 0
    const see = (u, v) => { if (u < a) a = u; if (u > c) c = u; if (v < b) b = v; if (v > d) d = v }
    for (const k of path) {
      if (k[0] === 'Z') continue
      if (k[0] === 'C') for (const [p, q, w, z] of [[x, k[1], k[3], k[5]], [y, k[2], k[4], k[6]]]) { // where the curve turns back
        const A = z - 3 * w + 3 * q - p, B = 2 * (w - 2 * q + p), E = q - p, D = B * B - 4 * A * E
        for (const t of Math.abs(A) < 1e-9 ? [-E / B] : D < 0 ? [] : [(-B + Math.sqrt(D)) / (2 * A), (-B - Math.sqrt(D)) / (2 * A)]) if (t > 0 && t < 1) { const m = 1 - t, at = (i, j) => m * m * m * i + 3 * m * m * t * k[j] + 3 * m * t * t * k[j + 2] + t * t * t * k[j + 4]; see(at(x, 1), at(y, 2)) }
      }
      x = k[k.length - 2]; y = k[k.length - 1]; see(x, y)
    }
    return { x: a, y: b, w: c - a, h: d - b }
  }
  const text = path => path.map(c => c[0] + c.slice(1).map(v => +v.toFixed(3)).join(' ')).join('')
  root.NCGeometry = { where, mark, map, bounds, text }
})(typeof window === 'undefined' ? globalThis : window)
