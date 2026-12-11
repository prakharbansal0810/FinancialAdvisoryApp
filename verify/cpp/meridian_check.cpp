// Independent C++17 re-implementation of Meridian's numeric kernels (EMI, amortisation, compounding,
// debt payoff, seeded Monte-Carlo). It is checked against golden.json produced by the JavaScript engine,
// so a bug in either implementation shows up as a mismatch.
//   build: clang++ -O2 -std=c++17 meridian_check.cpp -o meridian_check
//   run:   ./meridian_check ../golden.json
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <fstream>
#include <map>
#include <sstream>
#include <string>
#include <vector>

// ---- seeded RNG: bit-for-bit port of the JS mulberry32 + Box-Muller ----
struct Rng {
  uint32_t a;
  explicit Rng(uint32_t seed) : a(seed) {}
  double next() {
    a += 0x6D2B79F5u;
    uint32_t t = (a ^ (a >> 15)) * (1u | a);
    t = (t + (t ^ (t >> 7)) * (61u | t)) ^ t;
    return (t ^ (t >> 14)) / 4294967296.0;
  }
  double randn() {
    double u = 0, v = 0;
    while (u == 0) u = next();
    while (v == 0) v = next();
    return std::sqrt(-2.0 * std::log(u)) * std::cos(2.0 * M_PI * v);
  }
};

constexpr int PATHS = 1500, MAXM = 600;

static double emi(double P, double rate, int n) {
  if (P <= 0 || n <= 0) return 0;
  double r = rate / 1200;
  return r == 0 ? P / n : P * r * std::pow(1 + r, n) / (std::pow(1 + r, n) - 1);
}
struct Amort { double pay, interest; int months; };
static Amort amortize(double P, double rate, int n, double extra, double lump) {
  double r = rate / 1200, pay = emi(P, rate, n), bal = std::max(0.0, P - lump), interest = 0;
  int t = 0;
  while (bal > 0.5 && t < n + 1) {
    double i = bal * r, princ = std::min(bal, pay + extra - i);
    if (princ <= 0) break;
    bal -= princ; interest += i; t++;
  }
  return {pay, interest, t};
}
static double fv(double init, double monthly, int years, double rate, double stepUp) {
  double r = std::pow(1 + rate / 100, 1.0 / 12) - 1, su = stepUp / 100, v = init;
  for (int t = 0; t < years * 12; t++) v = v * (1 + r) + monthly * std::pow(1 + su, t / 12);
  return v;
}
struct Debt { double bal, rate, min; };
struct Payoff { int months; double interest; };
static Payoff payoff(std::vector<Debt> ds, double budget, bool snowball) {
  double minTotal = 0;
  for (auto& d : ds) minTotal += d.min;
  if (budget < minTotal) budget = minTotal;
  int month = 0; double interest = 0;
  auto any = [&] { for (auto& d : ds) if (d.bal > 0.5) return true; return false; };
  while (any() && month < 600) {
    month++;
    double pool = budget;
    for (auto& d : ds) if (d.bal > 0) { double i = d.bal * d.rate / 1200; d.bal += i; interest += i; }
    for (auto& d : ds) if (d.bal > 0) { double pay = std::min(d.bal, d.min); d.bal -= pay; pool -= pay; }
    std::vector<Debt*> live;
    for (auto& d : ds) if (d.bal > 0.5) live.push_back(&d);
    std::stable_sort(live.begin(), live.end(), [&](Debt* x, Debt* y) { return snowball ? x->bal < y->bal : x->rate > y->rate; });
    for (auto* d : live) { if (pool <= 0) break; double pay = std::min(d->bal, pool); d->bal -= pay; pool -= pay; }
  }
  return {month, interest};
}

struct Sim { std::vector<double> nominal[5], real[5]; std::vector<double> final_sorted; };
static const double PCT[5] = {0.1, 0.25, 0.5, 0.75, 0.9};
static double pctile(const std::vector<double>& s, double p) {
  double i = (s.size() - 1) * p; size_t lo = (size_t)std::floor(i), hi = (size_t)std::ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}
static std::vector<float> make_shocks() {
  Rng rng(20260101u);
  std::vector<float> z((size_t)PATHS * MAXM);
  for (auto& x : z) x = (float)rng.randn();   // the JS engine stores shocks as float32
  return z;
}
static Sim simulate(const std::vector<float>& z, double initial, double contrib, int years, double mu_pct, double vol_pct, double infl_pct) {
  double mu = mu_pct / 100, vol = std::max(vol_pct, 0.01) / 100;
  double s2 = std::log(1 + vol * vol / ((1 + mu) * (1 + mu)));
  double m = (std::log(1 + mu) - 0.5 * s2) / 12, sd = std::sqrt(s2 / 12), infl = infl_pct / 100;
  std::vector<double> vals(PATHS, initial);
  Sim out;
  for (int t = 0; t < years * 12; t++) {
    for (int i = 0; i < PATHS; i++) vals[i] = (vals[i] + contrib) * std::exp(m + sd * (double)z[(size_t)i * MAXM + t]);
    if ((t + 1) % 12 == 0) {
      std::vector<double> s = vals; std::sort(s.begin(), s.end());
      double defl = std::pow(1 + infl, (t + 1) / 12);
      for (int k = 0; k < 5; k++) { double v = pctile(s, PCT[k]); out.nominal[k].push_back(v); out.real[k].push_back(v / defl); }
      if ((t + 1) / 12 == years) out.final_sorted = s;
    }
  }
  return out;
}
static double prob_at_least(const Sim& s, double target) {
  size_t n = s.final_sorted.size();
  size_t lo = std::lower_bound(s.final_sorted.begin(), s.final_sorted.end(), target) - s.final_sorted.begin();
  return (double)(n - lo) / n;
}

static std::map<std::string, double> load_flat_json(const char* path) {
  std::ifstream f(path); std::stringstream ss; ss << f.rdbuf();
  std::string s = ss.str(); std::map<std::string, double> m;
  size_t p = 0;
  while ((p = s.find('"', p)) != std::string::npos) {
    size_t q = s.find('"', p + 1); std::string key = s.substr(p + 1, q - p - 1);
    size_t c = s.find(':', q); m[key] = std::strtod(s.c_str() + c + 1, nullptr);
    p = s.find_first_of(",}", c);
    if (p == std::string::npos) break;
  }
  return m;
}

int main(int argc, char** argv) {
  const char* path = argc > 1 ? argv[1] : "../golden.json";
  auto gold = load_flat_json(path);
  if (gold.empty()) { std::fprintf(stderr, "could not read %s\n", path); return 2; }

  std::map<std::string, double> got;
  got["emi"] = emi(1000000, 9.5, 240);
  Amort a = amortize(1000000, 9.5, 240, 5000, 100000);
  got["amort_pay"] = a.pay; got["amort_months"] = a.months; got["amort_interest"] = a.interest;
  got["fv_final"] = fv(100000, 20000, 15, 9, 5);
  std::vector<Debt> debts = {{200000, 24, 6000}, {800000, 9, 9000}, {50000, 14, 2500}};
  Payoff av = payoff(debts, 25000, false), sn = payoff(debts, 25000, true);
  got["payoff_av_months"] = av.months; got["payoff_av_interest"] = av.interest;
  got["payoff_sn_months"] = sn.months; got["payoff_sn_interest"] = sn.interest;
  auto z = make_shocks();
  Sim s20 = simulate(z, 500000, 20000, 20, 9, 14, 5);
  got["sim20_p10_real"] = s20.real[0].back(); got["sim20_p50_real"] = s20.real[2].back(); got["sim20_p90_real"] = s20.real[4].back();
  got["sim20_p50_nominal"] = s20.nominal[2].back(); got["sim20_prob"] = prob_at_least(s20, 14000000);
  Sim s5 = simulate(z, 100000, 5000, 5, 6, 10, 3);
  got["sim5_p50_nominal"] = s5.nominal[2].back(); got["sim5_p10_nominal"] = s5.nominal[0].back();
  got["stress_gfc"] = 0.60 * -50 + 0.25 * 5 + 0.10 * 25 + 0.05 * 1;

  int bad = 0;
  for (auto& kv : gold) {
    auto it = got.find(kv.first);
    if (it == got.end()) { std::printf("MISSING  %-20s\n", kv.first.c_str()); bad++; continue; }
    double rel = std::fabs(it->second - kv.second) / std::max(1.0, std::fabs(kv.second));
    bool ok = rel < 1e-6;
    std::printf("%s  %-20s js=%-22.10g c++=%-22.10g rel.err=%.2e\n", ok ? "PASS" : "FAIL", kv.first.c_str(), kv.second, it->second, rel);
    if (!ok) bad++;
  }
  std::printf("\n%s: %zu checks, %d failed\n", bad ? "FAILED" : "OK", gold.size(), bad);
  return bad ? 1 : 0;
}
