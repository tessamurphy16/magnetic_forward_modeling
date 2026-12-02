const $ = id => document.getElementById(id);
const radians = Math.PI / 180;
const fmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const degrees = value => Number.isFinite(value) ? fmt.format(value || 0) + "°" : "—";

function arrow(start, end, kind, maxHead = 8) {
  const [x, y] = start;
  const [tx, ty] = end;
  const length = Math.hypot(tx - x, ty - y);
  if (length < .01) return "";
  const ux = (tx - x) / length;
  const uy = (ty - y) / length;
  const head = Math.min(maxHead, length * .42);
  const wing = head * .52;
  return `<path class="diagram-arrow ${kind}" d="M${x} ${y}L${tx} ${ty}
    M${tx - head * ux + wing * uy} ${ty - head * uy - wing * ux}L${tx} ${ty}
    L${tx - head * ux - wing * uy} ${ty - head * uy + wing * ux}"/>`;
}

function bearingPoint(origin, bearing, length) {
  return [origin[0] + length * Math.sin(bearing * radians),
    origin[1] - length * Math.cos(bearing * radians)];
}

function axes(x, y, width, height) {
  return `${arrow([10, y], [width - 30, y], "diagram-axis", 6)}
    ${arrow([x, 9], [x, height - 19], "diagram-axis", 6)}
    <text x="${width - 7}" y="${y + 4}" text-anchor="end">+x</text>
    <text x="${x + 7}" y="${height - 7}">+z</text>`;
}

export function showOrientation(metadata, azimuth) {
  const d = metadata?.field.declination_deg;
  const relative = Number.isFinite(d) && Number.isFinite(azimuth) ?
    ((d - azimuth + 540) % 360) - 180 : NaN;
  $("bearing-d").textContent = d === null ? "Undefined" : degrees(d);
  $("bearing-a").textContent = degrees(azimuth);
  $("relative-heading").textContent = degrees(relative);

  const origin = [90, 78];
  let arc = "";
  if (Number.isFinite(relative) && relative !== 0) {
    const start = bearingPoint(origin, azimuth, 25);
    const end = bearingPoint(origin, d, 25);
    arc = `<path class="angle-arc" d="M${start.join(" ")} A25 25 0 0 ${relative > 0 ? 1 : 0} ${end.join(" ")}"/>`;
  }
  $("compass").innerHTML = `<circle class="diagram-circle" cx="90" cy="78" r="54"/>
    <path class="diagram-axis" d="M36 78H144M90 24V132"/>
    <g text-anchor="middle"><text x="90" y="17">N</text><text x="155" y="82">E</text>
    <text x="90" y="148">S</text><text x="24" y="82">W</text></g>
    ${arc}
    ${Number.isFinite(d) ? arrow(origin, bearingPoint(origin, d, 50), "field-background") : ""}
    ${Number.isFinite(azimuth) ? arrow(origin, bearingPoint(origin, azimuth, 36), "field-survey") : ""}`;

  const [x, , z] = metadata?.background ?? [0, 0, 0];
  const length = Math.hypot(x, z);
  const visible = metadata && length > metadata.field.total_nt * 1e-12;
  $("true-inclination").textContent = degrees(metadata?.field.inclination_deg);
  $("projected-inclination").textContent = visible ? degrees(Math.atan2(z, x) / radians) :
    metadata ? "Undefined (near-zero projection)" : "—";
  $("section-field").innerHTML = `${axes(80, 70, 180, 156)}
    ${visible ? arrow([80, 70], [80 + 51 * x / length, 70 + 51 * z / length], "field-background") : ""}`;
}

export function showSuperposition({ arrays, metadata }, index) {
  const background = metadata.background;
  const anomaly = arrays.profile_vector_anomaly_nt.subarray(index * 3, (index + 1) * 3);
  const total = background.map((value, i) => value + anomaly[i]);
  const bMagnitude = Math.hypot(...background);
  const aMagnitude = Math.hypot(...anomaly);
  const dot = background.reduce((sum, value, i) => sum + value * anomaly[i], 0);
  const [bx, bs, bz] = background;
  const [dx, ds, dz] = anomaly;
  const crossMagnitude = Math.hypot(bs * dz - bz * ds, bz * dx - bx * dz, bx * ds - bs * dx);
  const angle = Math.atan2(crossMagnitude, dot) / radians;
  $("vector-angle").textContent = aMagnitude ? degrees(angle) : "Undefined (zero ΔB)";
  $("observation-distance").textContent = fmt.format(arrays.x[index]) + " m";
  $("profile-position").setAttribute("aria-valuetext", $("observation-distance").textContent);
  $("observation-anomaly").textContent = Number(arrays.profile[index].toPrecision(12)) + " nT";

  const rows = [["B₀", "field-background", background], ["ΔB", "field-anomaly", anomaly],
    ["B<sub>total</sub>", "field-total", total]];
  $("vector-values").innerHTML = rows.map(([label, kind, vector]) =>
    `<tr><th scope="row"><i class="key ${kind}"></i>${label}</th>
      ${[...vector, Math.hypot(...vector)].map(value => `<td>${fmt.format(value || 0)}</td>`).join("")}</tr>`
  ).join("");

  const origin = [140, 71];
  const scale = 54 / Math.max(bMagnitude, Math.hypot(...total));
  const tip = vector => [origin[0] + scale * vector[0], origin[1] + scale * vector[2]];
  $("vector-sum").innerHTML = `${axes(...origin, 280, 156)}
    ${arrow(origin, tip(total), "field-total")}
    ${arrow(origin, tip(background), "field-background")}
    ${arrow(tip(background), tip(total), "field-anomaly")}`;

  const projectedAnomaly = Math.hypot(anomaly[0], anomaly[2]);
  const insetScale = projectedAnomaly ? Math.max(scale, 44 / projectedAnomaly) : scale;
  $("inset-caption").textContent = projectedAnomaly ?
    "Survey-plane ΔB · " + fmt.format(insetScale / scale) + "× the shared scale" :
    "Survey-plane ΔB · Zero projection";
  $("vector-inset").innerHTML = `${axes(140, 60, 280, 132)}
    <circle class="field-background vector-origin" cx="140" cy="60" r="3"/>
    ${arrow([140, 60], [140 + anomaly[0] * insetScale, 60 + anomaly[2] * insetScale], "field-anomaly")}
    <text x="148" y="53">Tip of B₀</text>`;
}
