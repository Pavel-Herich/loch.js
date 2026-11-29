/**
 * Magnetic declination from the World Magnetic Model WMM2025 (NOAA NCEI and the British Geological
 * Survey, public domain), valid 2025.0–2030.0. Coefficients from WMM.COF (epoch 2025.0, released
 * 11/13/2024): n, m, g, h, g per year, h per year (nT). Synthesis as in NOAA's geomag program:
 * geodetic → geocentric, Schmidt semi-normalised Legendre functions to degree 12, then the field
 * turned back to geodetic north.
 */
const EPOCH = 2025;
const COF: [number, number, number, number, number, number][] = [
  [1, 0, -29351.8, 0.0, 12.0, 0.0],
  [1, 1, -1410.8, 4545.4, 9.7, -21.5],
  [2, 0, -2556.6, 0.0, -11.6, 0.0],
  [2, 1, 2951.1, -3133.6, -5.2, -27.7],
  [2, 2, 1649.3, -815.1, -8.0, -12.1],
  [3, 0, 1361.0, 0.0, -1.3, 0.0],
  [3, 1, -2404.1, -56.6, -4.2, 4.0],
  [3, 2, 1243.8, 237.5, 0.4, -0.3],
  [3, 3, 453.6, -549.5, -15.6, -4.1],
  [4, 0, 895.0, 0.0, -1.6, 0.0],
  [4, 1, 799.5, 278.6, -2.4, -1.1],
  [4, 2, 55.7, -133.9, -6.0, 4.1],
  [4, 3, -281.1, 212.0, 5.6, 1.6],
  [4, 4, 12.1, -375.6, -7.0, -4.4],
  [5, 0, -233.2, 0.0, 0.6, 0.0],
  [5, 1, 368.9, 45.4, 1.4, -0.5],
  [5, 2, 187.2, 220.2, 0.0, 2.2],
  [5, 3, -138.7, -122.9, 0.6, 0.4],
  [5, 4, -142.0, 43.0, 2.2, 1.7],
  [5, 5, 20.9, 106.1, 0.9, 1.9],
  [6, 0, 64.4, 0.0, -0.2, 0.0],
  [6, 1, 63.8, -18.4, -0.4, 0.3],
  [6, 2, 76.9, 16.8, 0.9, -1.6],
  [6, 3, -115.7, 48.8, 1.2, -0.4],
  [6, 4, -40.9, -59.8, -0.9, 0.9],
  [6, 5, 14.9, 10.9, 0.3, 0.7],
  [6, 6, -60.7, 72.7, 0.9, 0.9],
  [7, 0, 79.5, 0.0, -0.0, 0.0],
  [7, 1, -77.0, -48.9, -0.1, 0.6],
  [7, 2, -8.8, -14.4, -0.1, 0.5],
  [7, 3, 59.3, -1.0, 0.5, -0.8],
  [7, 4, 15.8, 23.4, -0.1, 0.0],
  [7, 5, 2.5, -7.4, -0.8, -1.0],
  [7, 6, -11.1, -25.1, -0.8, 0.6],
  [7, 7, 14.2, -2.3, 0.8, -0.2],
  [8, 0, 23.2, 0.0, -0.1, 0.0],
  [8, 1, 10.8, 7.1, 0.2, -0.2],
  [8, 2, -17.5, -12.6, 0.0, 0.5],
  [8, 3, 2.0, 11.4, 0.5, -0.4],
  [8, 4, -21.7, -9.7, -0.1, 0.4],
  [8, 5, 16.9, 12.7, 0.3, -0.5],
  [8, 6, 15.0, 0.7, 0.2, -0.6],
  [8, 7, -16.8, -5.2, -0.0, 0.3],
  [8, 8, 0.9, 3.9, 0.2, 0.2],
  [9, 0, 4.6, 0.0, -0.0, 0.0],
  [9, 1, 7.8, -24.8, -0.1, -0.3],
  [9, 2, 3.0, 12.2, 0.1, 0.3],
  [9, 3, -0.2, 8.3, 0.3, -0.3],
  [9, 4, -2.5, -3.3, -0.3, 0.3],
  [9, 5, -13.1, -5.2, 0.0, 0.2],
  [9, 6, 2.4, 7.2, 0.3, -0.1],
  [9, 7, 8.6, -0.6, -0.1, -0.2],
  [9, 8, -8.7, 0.8, 0.1, 0.4],
  [9, 9, -12.9, 10.0, -0.1, 0.1],
  [10, 0, -1.3, 0.0, 0.1, 0.0],
  [10, 1, -6.4, 3.3, 0.0, 0.0],
  [10, 2, 0.2, 0.0, 0.1, -0.0],
  [10, 3, 2.0, 2.4, 0.1, -0.2],
  [10, 4, -1.0, 5.3, -0.0, 0.1],
  [10, 5, -0.6, -9.1, -0.3, -0.1],
  [10, 6, -0.9, 0.4, 0.0, 0.1],
  [10, 7, 1.5, -4.2, -0.1, 0.0],
  [10, 8, 0.9, -3.8, -0.1, -0.1],
  [10, 9, -2.7, 0.9, -0.0, 0.2],
  [10, 10, -3.9, -9.1, -0.0, -0.0],
  [11, 0, 2.9, 0.0, 0.0, 0.0],
  [11, 1, -1.5, 0.0, -0.0, -0.0],
  [11, 2, -2.5, 2.9, 0.0, 0.1],
  [11, 3, 2.4, -0.6, 0.0, -0.0],
  [11, 4, -0.6, 0.2, 0.0, 0.1],
  [11, 5, -0.1, 0.5, -0.1, -0.0],
  [11, 6, -0.6, -0.3, 0.0, -0.0],
  [11, 7, -0.1, -1.2, -0.0, 0.1],
  [11, 8, 1.1, -1.7, -0.1, -0.0],
  [11, 9, -1.0, -2.9, -0.1, 0.0],
  [11, 10, -0.2, -1.8, -0.1, 0.0],
  [11, 11, 2.6, -2.3, -0.1, 0.0],
  [12, 0, -2.0, 0.0, 0.0, 0.0],
  [12, 1, -0.2, -1.3, 0.0, -0.0],
  [12, 2, 0.3, 0.7, -0.0, 0.0],
  [12, 3, 1.2, 1.0, -0.0, -0.1],
  [12, 4, -1.3, -1.4, -0.0, 0.1],
  [12, 5, 0.6, -0.0, -0.0, -0.0],
  [12, 6, 0.6, 0.6, 0.1, -0.0],
  [12, 7, 0.5, -0.1, -0.0, -0.0],
  [12, 8, -0.1, 0.8, 0.0, 0.0],
  [12, 9, -0.4, 0.1, 0.0, -0.0],
  [12, 10, -0.2, -1.0, -0.1, -0.0],
  [12, 11, -1.3, 0.1, -0.0, 0.0],
  [12, 12, -0.7, 0.2, -0.1, -0.1]
];
const N = 12;
const A = 6378.137, F = 1 / 298.257223563, E2 = F * (2 - F), R_REF = 6371.2;
const DEG = Math.PI / 180;

/** Decimal year of a date (2026-07-02 ≈ 2026.5). */
export function decimalYear(date: Date) {
  const y = date.getUTCFullYear(), start = Date.UTC(y, 0, 1), end = Date.UTC(y + 1, 0, 1);
  return y + (date.getTime() - start) / (end - start);
}

/** Schmidt semi-normalisation factors S[n][m]. */
const SCHMIDT = (() => {
  const s: number[][] = Array.from({ length: N + 1 }, () => new Array(N + 1).fill(0));
  s[0][0] = 1;
  for (let n = 1; n <= N; n++) {
    s[n][0] = s[n - 1][0] * (2 * n - 1) / n;
    for (let m = 1; m <= n; m++) s[n][m] = s[n][m - 1] * Math.sqrt((n - m + 1) * (m === 1 ? 2 : 1) / (n + m));
  }
  return s;
})();

/** East-positive declination in degrees at a WGS 84 position: true bearing = magnetic bearing + declination. */
export function magneticDeclination(latitude: number, longitude: number, heightKm = 0, year = decimalYear(new Date())) {
  const dt = year - EPOCH, phi = latitude * DEG, lambda = longitude * DEG;
  // geodetic → geocentric
  const rc = A / Math.sqrt(1 - E2 * Math.sin(phi) ** 2);
  const p = (rc + heightKm) * Math.cos(phi), z = (rc * (1 - E2) + heightKm) * Math.sin(phi);
  const r = Math.hypot(p, z), phiC = Math.asin(z / r);
  // Gauss-normalised Legendre functions of the colatitude and their derivatives by it
  const ct = Math.sin(phiC), st = Math.cos(phiC);
  const P: number[][] = Array.from({ length: N + 1 }, () => new Array(N + 1).fill(0));
  const dP: number[][] = Array.from({ length: N + 1 }, () => new Array(N + 1).fill(0));
  P[0][0] = 1;
  for (let n = 1; n <= N; n++) for (let m = 0; m <= n; m++) {
    if (n === m) {
      P[n][m] = st * P[n - 1][m - 1];
      dP[n][m] = st * dP[n - 1][m - 1] + ct * P[n - 1][m - 1];
    } else {
      const k = m > n - 2 ? 0 : ((n - 1) ** 2 - m * m) / ((2 * n - 1) * (2 * n - 3));
      const p2 = m > n - 2 ? 0 : P[n - 2][m], d2 = m > n - 2 ? 0 : dP[n - 2][m];
      P[n][m] = ct * P[n - 1][m] - k * p2;
      dP[n][m] = ct * dP[n - 1][m] - st * P[n - 1][m] - k * d2;
    }
  }
  let x = 0, y = 0, zz = 0;
  for (const [n, m, g0, h0, dg, dh] of COF) {
    const s = SCHMIDT[n][m], g = (g0 + dt * dg) * s, h = (h0 + dt * dh) * s, ratio = (R_REF / r) ** (n + 2);
    const cos = Math.cos(m * lambda), sin = Math.sin(m * lambda), t1 = g * cos + h * sin;
    x += ratio * t1 * dP[n][m];                       // north (geocentric)
    y += ratio * m * (g * sin - h * cos) * P[n][m];   // east, divided by cos(phiC) below
    zz -= ratio * (n + 1) * t1 * P[n][m];             // down
  }
  y = st > 1e-12 ? y / st : y;
  // geocentric → geodetic north
  const psi = phi - phiC, north = x * Math.cos(psi) + zz * Math.sin(psi);
  return Math.atan2(y, north) / DEG;
}
