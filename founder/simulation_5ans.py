#!/usr/bin/env python3
"""Simulation sur 5 ans (60 mois) de FidéliPass. Bibliothèque standard uniquement, pas de réseau.

Prolonge l'outil du CFO (founder-cfo/unit_economics.py, limité à 12 mois) : abonnés payants par
cohorte, canaux d'acquisition, résiliation, offres et facturation, coûts d'équipe et
d'infrastructure, impôts, trésorerie et levées. Chaque nombre vient de founder/simulation.json.

    python simulation_5ans.py founder/simulation.json --out founder/simulation-5ans.md
    python simulation_5ans.py founder/simulation.json --json founder/simulation-5ans.json

Ce que le rapport contient : chaque scénario année par année, les variantes (« tous les cas »),
le prix testé avec les réponses du panel, le Monte-Carlo autour du scénario objectif, les
sensibilités et le volume d'acquisition nécessaire pour atteindre l'objectif.
"""

import argparse
import copy
import glob
import json
import math
import os
import random
import statistics
import sys


# ── outils ──────────────────────────────────────────────────────────────────────
def merge(base, over):
    out = copy.deepcopy(base)
    for k, v in (over or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = merge(out[k], v)
        else:
            out[k] = copy.deepcopy(v)
    return out


def step(schedule, m):
    """Valeur du dernier point [mois, valeur] dont le mois est <= m."""
    val = 0.0
    for month, v in schedule:
        if month <= m:
            val = v
    return float(val)


def lin(schedule, m):
    """Interpolation linéaire entre les points [mois, valeur]."""
    pts = sorted(schedule)
    if m <= pts[0][0]:
        return float(pts[0][1])
    for (m0, v0), (m1, v1) in zip(pts, pts[1:]):
        if m0 <= m <= m1:
            return v0 + (v1 - v0) * (m - m0) / float(m1 - m0)
    return float(pts[-1][1])


def tier(tiers, x):
    val = 0.0
    for threshold, v in tiers:
        if x >= threshold:
            val = v
    return float(val)


def label(start, m):
    y, mo = (int(p) for p in start.split("-"))
    idx = (y * 12 + mo - 1) + (m - 1)
    return "%d-%02d" % (idx // 12, idx % 12 + 1)


def eur(v):
    sign = "-" if v < 0 else ""
    v = abs(v)
    if v >= 1e6:
        return "%s%s M€" % (sign, ("%.2f" % (v / 1e6)).replace(".", ","))
    return "%s%s €" % (sign, "{:,.0f}".format(v).replace(",", " "))


def num(v):
    return "{:,.0f}".format(v).replace(",", " ")


def pct(v):
    return ("%.1f %%" % (v * 100)).replace(".", ",")


# ── le modèle ───────────────────────────────────────────────────────────────────
def simulate(p):
    M = int(p["months"])
    mk, pr, mix, ch, ac, co, tx, ca = (p[k] for k in ("market", "prices", "mix", "churn", "acquisition", "costs", "tax", "cash"))
    early_n = int(ch["early_months"])
    pops = {"direct": {"early": [0.0] * early_n, "mature": 0.0}, "partner": {"early": [0.0] * early_n, "mature": 0.0}}
    pro = ess = 0.0
    reps_hired = []  # mois d'embauche de chaque commercial en poste
    cash = float(ca["start"])
    deferred = 0.0
    loans = []
    loss_carry = 0.0
    year_profit = 0.0
    micro = True
    micro_revenue_year = 0.0
    heads_prev = 0
    boot = p.get("bootstrap")  # règles autofinancées : on n'embauche et on ne dépense que si la trésorerie suit
    reps_now = 0
    mrr_prev = 0.0
    rows = []
    cum = {"new": 0.0, "churned": 0.0, "trials": 0.0, "funding": 0.0}

    for m in range(1, M + 1):
        active_prev = sum(sum(x["early"]) + x["mature"] for x in pops.values())
        unlocked = mk["sam_fr"] + (mk["sam_other"] if m >= mk["expansion_month"] else 0)
        sat = max(0.0, 1.0 - active_prev / (unlocked * mk["max_share"]))
        intl = 1.0 + (mk["sam_other"] / float(mk["sam_fr"]) if m >= mk["expansion_month"] else 0.0)
        wallet = ac["wallet_penalty"] if m < ac["wallet_ready_month"] else 1.0
        boost = step(ac.get("conversion_boost", [[1, 1.0]]), m)
        conv_f = wallet * boost * sat

        # acquisition
        organic_trials = lin(ac["organic_trials"], m) * intl * ac.get("organic_mult", 1.0)
        referral_trials = ac["referral_k"] * active_prev
        trials = organic_trials + referral_trials
        new_organic = trials * ac["trial_conv"] * conv_f
        visits = lin(ac["founder_visits"], m)
        new_field = visits * ac["visit_to_paid"] * conv_f
        reps = int(round(step(ac["reps"], m)))
        if boot:
            if reps > reps_now and cash >= boot["rep_cash_buffer"]:
                reps_now += 1
            reps = min(reps, reps_now)
        reps_now = reps
        while len(reps_hired) < reps:
            reps_hired.append(m)
        while len(reps_hired) > reps:
            reps_hired.pop()
        ramp = ac["rep_ramp"]
        rep_capacity = sum(ramp[min(m - h, len(ramp) - 1)] for h in reps_hired)
        rep_paid = ac["rep_visits_month"] * ac["visit_to_paid"] * ac.get("rep_skill", 1.0) if "rep_visits_month" in ac else ac["rep_paid_month"]
        new_reps = rep_capacity * rep_paid * conv_f
        ads = step(ac["ads_budget"], m) * intl
        if boot:
            ads = min(ads, boot["ads_mrr_share"] * mrr_prev)
        ads_trials = ads / ac["cost_per_trial"] if ac["cost_per_trial"] else 0.0
        new_ads = ads_trials * ac["ads_conv"] * conv_f
        pa = ac["partners"]
        partner_trials = 0.0
        if m >= pa["start"]:
            partner_trials = pa["trials_max"] * min(1.0, (m - pa["start"] + 1) / float(pa["ramp_months"]))
        new_partner = partner_trials * pa["conv"] * conv_f
        new_direct = new_organic + new_field + new_reps + new_ads
        new_total = new_direct + new_partner

        # résiliation (les annuels ne peuvent partir qu'au renouvellement)
        red = 1.0 - mix["annual_share"] * ch["annual_reduction"]
        c_early, c_mature = ch["early"] * red, ch["mature"] * red
        churned = 0.0
        for name, pop in pops.items():
            lost_e = [x * c_early for x in pop["early"]]
            lost_m = pop["mature"] * c_mature
            churned += sum(lost_e) + lost_m
            survivors = [x - l for x, l in zip(pop["early"], lost_e)]
            pop["mature"] = pop["mature"] - lost_m + survivors[-1]
            pop["early"] = [new_direct if name == "direct" else new_partner] + survivors[:-1]
        active = sum(sum(x["early"]) + x["mature"] for x in pops.values())
        partner_active = sum(pops["partner"]["early"]) + pops["partner"]["mature"]
        survive = (active_prev - churned) / active_prev if active_prev else 0.0
        pro *= survive
        ess *= survive
        pro += new_total * mix["pro_share0"]
        ess += new_total * (1 - mix["pro_share0"])
        if active and pro / active < mix["pro_share_max"]:
            up = ess * mix["upgrade_rate"]
            pro += up
            ess -= up

        # revenu
        year_idx = (m - 1) // 12 + 1
        idx = (1 + pr["increase_pct"]) ** max(0, year_idx - pr["increase_from_year"] + 1) if pr["increase_pct"] else 1.0
        a = mix["annual_share"]
        arpu_ess = ((1 - a) * pr["ess_m"] + a * pr["ess_a"]) * idx
        arpu_pro = ((1 - a) * pr["pro_m"] + a * pr["pro_a"]) * idx
        mrr = (ess * arpu_ess + pro * arpu_pro) * mix["sites_factor"]
        arpu = mrr / active if active else 0.0
        revenue = mrr
        annual_mrr = (ess * pr["ess_a"] + pro * pr["pro_a"]) * idx * a * mix["sites_factor"]
        new_deferred = annual_mrr * 5.5
        d_deferred = new_deferred - deferred
        deferred = new_deferred

        # coûts variables
        invoices = active * (1 - a) + active * a / 12.0
        payment = revenue * co["payment_pct"] + invoices * co["payment_fixed"]
        bad_debt = revenue * co["bad_debt"]
        infra = tier(co["infra_tiers"], active) + (co["infra_per_merchant"] + co["sms_per_merchant"]) * active + co["apple_dev_yearly"] / 12.0
        onboarding = new_total * co["onboarding_per_new"]
        commission = (partner_active / active * revenue * pa["commission"]) if active else 0.0

        # équipe
        support = math.ceil(active / co["support_per"]) if active >= co["support_start"] else 0
        devs = sum(1 for t in co["dev_thresholds"] if active >= t)
        growth = 1 if active >= co["growth_threshold"] else 0
        sales_mgr = reps // co["sales_mgr_per_reps"]
        admin = 1 if active >= co["admin_threshold"] else 0
        roles = [r for r in co.get("roles", []) if active >= r[0]]  # postes ajoutés par paliers de commerçants
        heads = 1 + support + devs + growth + reps + sales_mgr + admin + len(roles)
        hires = max(0, heads - heads_prev)
        heads_prev = heads
        founder = step(co["founder_pay"], m)
        if boot and cash < boot["founder_cash_buffer"]:
            founder = 0.0  # le fondateur ne se paie pas tant que la trésorerie est trop basse
        staff_support = support * co["support_cost"]
        staff_sales = reps * co["rep_cost"] + sales_mgr * co["sales_mgr_cost"] + growth * co["growth_cost"]
        staff_dev = devs * co["dev_cost"]
        staff_ga = founder + admin * co["admin_cost"] + sum(r[1] for r in roles)
        tools = co["tools_base"] + co["tools_per_head"] * heads
        office = co["office_per_head"] * heads if heads >= co["office_from_heads"] else 0.0
        accounting = step(co["accounting"], m)
        insurance = step(co["insurance"], m)
        marketing = step(co["marketing_fixed"], m)
        founder_travel = visits * co.get("visit_cost", 0.0)
        one_off = sum(v for month, v, _ in co["one_offs"] if month == m)
        hire_cost = hires * co["hire_cost"] if m > 1 else 0.0

        cogs = payment + bad_debt + infra + onboarding + staff_support
        sm = staff_sales + ads + marketing + commission + founder_travel
        rd = staff_dev
        ga = staff_ga + tools + office + accounting + insurance + one_off + hire_cost
        ebitda = revenue - cogs - sm - rd - ga

        # statut et impôts
        social = 0.0
        tax = 0.0
        micro_revenue_year += revenue
        if micro:
            social = revenue * tx["micro_social"]
            if micro_revenue_year > tx["micro_ceiling"] or m >= tx.get("company_month", 999):
                micro = False
        else:
            year_profit += ebitda
        if m % 12 == 0:
            if year_profit > 0:
                taxable = max(0.0, year_profit - loss_carry)
                loss_carry = max(0.0, loss_carry - year_profit)
                low = min(taxable, tx["low_cap"])
                tax = low * tx["low_rate"] + max(0.0, taxable - tx["low_cap"]) * tx["rate"]
            else:
                loss_carry += -year_profit
            year_profit = 0.0
            micro_revenue_year = 0.0

        # trésorerie
        funding = 0.0
        for f in ca["funding"]:
            if f["month"] == m:
                funding += f["amount"]
                if f["kind"] == "loan":
                    loans.append(dict(f))
        repay = 0.0
        for ln in loans:
            if ln["month"] + ln["grace"] < m <= ln["month"] + ln["grace"] + ln["term"]:
                repay += ln["amount"] / float(ln["term"])
        cash += ebitda - social - tax + d_deferred + funding - repay
        mrr_prev = mrr
        cum["new"] += new_total
        cum["churned"] += churned
        cum["trials"] += trials + ads_trials + partner_trials
        cum["funding"] += funding

        rows.append({
            "m": m, "label": label(p["start"], m), "active": active, "new": new_total, "churned": churned,
            "new_by_channel": {"organique + parrainage": new_organic, "terrain fondateur": new_field, "commerciaux": new_reps,
                               "publicité": new_ads, "partenaires": new_partner},
            "trials": trials + ads_trials + partner_trials, "pro_share": pro / active if active else 0.0,
            "mrr": mrr, "arpu": arpu, "revenue": revenue, "cogs": cogs, "sm": sm, "rd": rd, "ga": ga, "ebitda": ebitda, "founder_pay": founder,
            "social": social, "tax": tax, "cash": cash, "funding": funding, "repay": repay, "heads": heads, "reps": reps,
            "support": support, "devs": devs, "ads": ads, "micro": micro, "deferred": deferred,
        })
    return rows


# ── synthèse ────────────────────────────────────────────────────────────────────
def summarize(p, rows):
    years = []
    for y in range(len(rows) // 12):
        ys = rows[y * 12:(y + 1) * 12]
        rev = sum(r["revenue"] for r in ys)
        cogs = sum(r["cogs"] for r in ys)
        sm = sum(r["sm"] for r in ys)
        new = sum(r["new"] for r in ys)
        churned = sum(r["churned"] for r in ys)
        avg_active = statistics.mean(r["active"] for r in ys)
        years.append({
            "year": y + 1, "label": ys[-1]["label"][:4], "active_end": ys[-1]["active"], "new": new, "churned": churned,
            "revenue": rev, "gross_margin": (rev - cogs) / rev if rev else 0.0, "ebitda": sum(r["ebitda"] for r in ys),
            "cash_end": ys[-1]["cash"], "arr_end": ys[-1]["mrr"] * 12, "heads_end": ys[-1]["heads"],
            "reps_end": ys[-1]["reps"], "cac": sm / new if new else 0.0,
            "monthly_churn": churned / avg_active / 12 if avg_active else 0.0, "funding": sum(r["funding"] for r in ys),
        })
    last = rows[-1]
    min_cash_row = min(rows, key=lambda r: r["cash"])
    # rentable durablement : premier mois à partir duquel l'EBITDA reste positif jusqu'au mois 60
    be = None
    for r in reversed(rows):
        if r["ebitda"] < 0:
            break
        be = r["m"]
    reach = next((r["m"] for r in rows if r["active"] >= p.get("target", 10000)), None)
    tot_rev = sum(r["revenue"] for r in rows)
    tot_cogs = sum(r["cogs"] for r in rows)
    gm = (tot_rev - tot_cogs) / tot_rev if tot_rev else 0.0
    tot_new = sum(r["new"] for r in rows)
    tot_sm = sum(r["sm"] for r in rows)
    avg_active = statistics.mean(r["active"] for r in rows[12:]) if len(rows) > 12 else 1
    churn_m = sum(r["churned"] for r in rows[12:]) / avg_active / max(1, len(rows) - 12) if avg_active else 0.0
    arpu = last["arpu"]
    cac = tot_sm / tot_new if tot_new else 0.0
    ltv = arpu * gm / churn_m if churn_m else 0.0
    ec = p["end_customers"]
    stamps_total = sum(r["active"] * ec["stamps_per_day"] * 30 for r in rows)
    return {
        "years": years, "active_m60": last["active"], "arr_m60": last["mrr"] * 12, "mrr_m60": last["mrr"],
        "revenue_5y": tot_rev, "ebitda_5y": sum(r["ebitda"] for r in rows), "gross_margin_5y": gm,
        "min_cash": min_cash_row["cash"], "min_cash_month": min_cash_row["label"], "cash_m60": last["cash"],
        "breakeven_month": rows[be - 1]["label"] if be else None, "reach_target": rows[reach - 1]["label"] if reach else None,
        "new_5y": tot_new, "churned_5y": sum(r["churned"] for r in rows), "funding_5y": sum(r["funding"] for r in rows),
        "cac": cac, "ltv": ltv, "ltv_cac": ltv / cac if cac else 0.0,
        "payback_months": cac / (arpu * gm) if arpu and gm else 0.0, "monthly_churn_avg": churn_m, "arpu_m60": arpu,
        "heads_m60": last["heads"], "reps_m60": last["reps"], "pro_share_m60": last["pro_share"],
        "cards_m60": last["active"] * ec["cards_per_merchant"], "stamps_per_day_m60": last["active"] * ec["stamps_per_day"],
        "outbox_per_day_m60": last["active"] * ec["stamps_per_day"] * ec["outbox_per_stamp"], "stamps_5y": stamps_total,
        "channels_5y": {k: sum(r["new_by_channel"][k] for r in rows) for k in rows[0]["new_by_channel"]},
    }


# ── panel : prix acceptés ───────────────────────────────────────────────────────
def panel_acceptance(answers_dir):
    rows = []
    for fp in sorted(glob.glob(os.path.join(answers_dir, "*.json"))):
        try:
            with open(fp, encoding="utf-8") as fh:
                a = json.load(fh)
            rows.append((float(a["price_too_cheap"]), float(a["price_too_expensive"]), bool(a["buys"])))
        except (ValueError, KeyError, TypeError, json.JSONDecodeError):
            continue
    return rows


def acceptance(rows, price):
    """Part des répondants pour qui `price` est entre « trop bon marché » et « trop cher »."""
    if not rows:
        return None
    return sum(1 for cheap, too, _ in rows if cheap < price < too) / float(len(rows))


# ── variantes, Monte-Carlo, sensibilités, objectif ──────────────────────────────
def scale_paid(p, k):
    q = copy.deepcopy(p)
    q["acquisition"]["reps"] = [[mo, round(v * k)] for mo, v in p["acquisition"]["reps"]]
    q["acquisition"]["ads_budget"] = [[mo, v * k] for mo, v in p["acquisition"]["ads_budget"]]
    return q


def solve_target(p, target):
    base = simulate(p)[-1]["active"]
    if base >= target:
        return 1.0
    lo, hi = 1.0, 1.0
    for _ in range(12):
        hi *= 2
        if simulate(scale_paid(p, hi))[-1]["active"] >= target:
            break
    else:
        return None
    for _ in range(30):
        mid = (lo + hi) / 2
        if simulate(scale_paid(p, mid))[-1]["active"] >= target:
            hi = mid
        else:
            lo = mid
    return hi


def get(p, path):
    cur = p
    for k in path.split("."):
        cur = cur[k]
    return cur


def put(p, path, v):
    cur = p
    keys = path.split(".")
    for k in keys[:-1]:
        cur = cur[k]
    cur[keys[-1]] = v


def monte_carlo(p, spec, n, seed):
    rng = random.Random(seed)
    out = []
    for _ in range(n):
        q = copy.deepcopy(p)
        for item in spec:
            base = get(p, item["path"]) if item.get("kind") != "mult" else 1.0
            lo, hi = item["low"], item["high"]
            mode = item.get("mode", base)
            v = rng.triangular(lo, hi, min(max(mode, lo), hi))
            if item.get("kind") == "mult":
                for path in item["apply"]:
                    cur = get(q, path)
                    if isinstance(cur, list):
                        put(q, path, [[mo, x * v] for mo, x in cur])
                    else:
                        put(q, path, cur * v)
            else:
                put(q, item["path"], v)
        rows = simulate(q)
        out.append({"active": rows[-1]["active"], "arr": rows[-1]["mrr"] * 12, "min_cash": min(r["cash"] for r in rows),
                    "ebitda_y5": sum(r["ebitda"] for r in rows[48:60])})
    return out


def quantile(vals, q):
    s = sorted(vals)
    i = q * (len(s) - 1)
    lo, hi = int(math.floor(i)), int(math.ceil(i))
    return s[lo] + (s[hi] - s[lo]) * (i - lo)


def tornado(p, spec):
    base = simulate(p)
    res = []
    for item in spec:
        vals = []
        for v in (item["low"], item["high"]):
            q = copy.deepcopy(p)
            if item.get("kind") == "mult":
                for path in item["apply"]:
                    cur = get(q, path)
                    put(q, path, [[mo, x * v] for mo, x in cur] if isinstance(cur, list) else cur * v)
            else:
                put(q, item["path"], v)
            rows = simulate(q)
            vals.append((rows[-1]["active"], min(r["cash"] for r in rows)))
        res.append({"name": item["name"], "low": item["low"], "high": item["high"], "active_low": vals[0][0],
                    "active_high": vals[1][0], "cash_low": vals[0][1], "cash_high": vals[1][1],
                    "swing": abs(vals[1][0] - vals[0][0])})
    res.sort(key=lambda r: -r["swing"])
    return res, base[-1]["active"]


# ── rapport ─────────────────────────────────────────────────────────────────────
def year_table(s):
    L = ["| année | commerçants fin d'année | nouveaux | partis | CA | marge brute | EBITDA | trésorerie fin | ARR fin | équipe | CAC |",
         "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |"]
    for y in s["years"]:
        L.append("| %s | %s | %s | %s | %s | %s | %s | %s | %s | %d | %s |" % (
            y["label"], num(y["active_end"]), num(y["new"]), num(y["churned"]), eur(y["revenue"]), pct(y["gross_margin"]),
            eur(y["ebitda"]), eur(y["cash_end"]), eur(y["arr_end"]), y["heads_end"], eur(y["cac"])))
    return L


def scenario_block(name, sc, s, target):
    L = ["### %s" % sc.get("title", name), "", sc.get("story", ""), ""]
    L += year_table(s)
    L += ["",
          "- **Commerçants payants au mois 60 : %s** (objectif %s : %s)." % (
              num(s["active_m60"]), num(target), ("atteint en %s" % s["reach_target"]) if s["reach_target"] else "**non atteint**"),
          "- Revenu récurrent annuel (ARR) au mois 60 : %s ; CA cumulé sur 5 ans : %s ; EBITDA cumulé : %s." % (
              eur(s["arr_m60"]), eur(s["revenue_5y"]), eur(s["ebitda_5y"])),
          "- Rentabilité mensuelle durable (EBITDA ≥ 0) : %s." % (s["breakeven_month"] or "jamais sur 5 ans"),
          "- Point bas de trésorerie : %s en %s ; apports extérieurs sur 5 ans : %s ; trésorerie au mois 60 : %s." % (
              eur(s["min_cash"]), s["min_cash_month"], eur(s["funding_5y"]), eur(s["cash_m60"])),
          "- Unitaire : ARPU %s/mois, marge brute %s, résiliation moyenne %s/mois, CAC %s, LTV %s, LTV/CAC %s, retour sur CAC %s mois." % (
              eur(s["arpu_m60"]).replace(" €", " €"), pct(s["gross_margin_5y"]), pct(s["monthly_churn_avg"]), eur(s["cac"]),
              eur(s["ltv"]), ("%.1f" % s["ltv_cac"]).replace(".", ","), ("%.0f" % s["payback_months"])),
          "- D'où viennent les %s commerçants signés en 5 ans : %s." % (num(s["new_5y"]), ", ".join(
              "%s %s" % (k, num(v)) for k, v in s["channels_5y"].items() if v >= 0.5)),
          "- Équipe au mois 60 : %d personnes dont %d commerciaux ; part Pro %s." % (s["heads_m60"], s["reps_m60"], pct(s["pro_share_m60"])),
          ""]
    return L


def report(cfg, results):
    base = cfg["base"]
    target = base.get("target", 10000)
    L = ["# Simulation sur 5 ans (%s → %s)" % (label(base["start"], 1), label(base["start"], base["months"])), "",
         "Généré par `founder/simulation_5ans.py` depuis `founder/simulation.json`. Chaque hypothèse est dans le JSON,"
         " avec sa source ou la mention « estimation ». Montants hors taxes, en euros. Ce sont des projections, pas des"
         " prévisions : les vrais chiffres viendront des premiers commerçants payants.", ""]
    L += ["## 1. Les scénarios", "", "| scénario | commerçants M60 | ARR M60 | CA 5 ans | EBITDA 5 ans | point bas de trésorerie | apports | objectif 10 000 |",
          "| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |"]
    for name, (sc, s, _) in results["scenarios"].items():
        L.append("| %s | %s | %s | %s | %s | %s | %s | %s |" % (
            sc.get("title", name), num(s["active_m60"]), eur(s["arr_m60"]), eur(s["revenue_5y"]), eur(s["ebitda_5y"]),
            eur(s["min_cash"]), eur(s["funding_5y"]), s["reach_target"] or "non"))
    L.append("")
    for name, (sc, s, _) in results["scenarios"].items():
        L += scenario_block(name, sc, s, target)

    L += ["## 2. Tous les cas : variantes du scénario « %s »" % results["variants_of_title"], "",
          "Chaque ligne change une seule chose par rapport au scénario de référence.", "",
          "| cas | commerçants M60 | ARR M60 | EBITDA 5 ans | point bas de trésorerie | rentable dès | écart commerçants |",
          "| --- | ---: | ---: | ---: | ---: | --- | ---: |"]
    ref = results["variants_ref"]
    for v in results["variants"]:
        s = v["summary"]
        L.append("| %s | %s | %s | %s | %s | %s | %s |" % (
            v["title"], num(s["active_m60"]), eur(s["arr_m60"]), eur(s["ebitda_5y"]), eur(s["min_cash"]),
            s["breakeven_month"] or "jamais", ("%+d" % round(s["active_m60"] - ref["active_m60"])).replace("-", "−")))
    L.append("")

    if results.get("prices"):
        L += ["## 3. Le prix, testé avec les réponses du panel", "",
              "L'élasticité vient des %d réponses du panel : à chaque prix, la part des commerçants pour qui ce prix est entre"
              " leur seuil « trop bon marché » et leur seuil « trop cher ». La conversion de tous les canaux est multipliée par"
              " (part au prix testé / part à 29 €) puissance %s : l'exposant atténue l'effet, car des acheteurs simulés ne"
              " sont pas des clients." % (results["panel_n"], ("%.1f" % cfg.get("price_elasticity_damping", 1.0)).replace(".", ",")),
              "", "| Essentiel / Pro | part qui l'accepte | commerçants M60 | ARR M60 | EBITDA 5 ans | point bas de trésorerie |",
              "| --- | ---: | ---: | ---: | ---: | ---: |"]
        for row in results["prices"]:
            s = row["summary"]
            L.append("| %s € / %s € | %s | %s | %s | %s | %s |" % (
                num(row["ess"]), num(row["pro"]), pct(row["accept"]), num(s["active_m60"]), eur(s["arr_m60"]), eur(s["ebitda_5y"]), eur(s["min_cash"])))
        L.append("")

    mc = results["monte_carlo"]
    act = [r["active"] for r in mc]
    arr = [r["arr"] for r in mc]
    mcash = [r["min_cash"] for r in mc]
    L += ["## 4. Monte-Carlo : %d futurs possibles autour du scénario « %s »" % (len(mc), results["mc_title"]), "",
          "Chaque tirage change en même temps la résiliation, la conversion, la productivité des commerciaux, le coût de la"
          " publicité, le parrainage, l'organique et les partenaires, dans les fourchettes du JSON (loi triangulaire).", "",
          "| indicateur | P10 (mauvais) | P50 (médian) | P90 (bon) |", "| --- | ---: | ---: | ---: |",
          "| commerçants au mois 60 | %s | %s | %s |" % tuple(num(quantile(act, q)) for q in (0.1, 0.5, 0.9)),
          "| ARR au mois 60 | %s | %s | %s |" % tuple(eur(quantile(arr, q)) for q in (0.1, 0.5, 0.9)),
          "| point bas de trésorerie | %s | %s | %s |" % tuple(eur(quantile(mcash, q)) for q in (0.1, 0.5, 0.9)),
          "",
          "- **Probabilité d'atteindre %s commerçants au mois 60 : %s.**" % (num(target), pct(sum(1 for a in act if a >= target) / float(len(act)))),
          "- Probabilité de dépasser 5 000 : %s ; 2 000 : %s ; 1 000 : %s." % tuple(
              pct(sum(1 for a in act if a >= t) / float(len(act))) for t in (5000, 2000, 1000)),
          "- Probabilité que la trésorerie passe sous zéro malgré les levées prévues : %s." % pct(sum(1 for c in mcash if c < 0) / float(len(mcash))),
          ""]
    if results.get("mc_solo"):
        mc2 = results["mc_solo"]
        act2 = [r["active"] for r in mc2]
        L += ["Même exercice autour du scénario « %s » (sans levée) : P10 %s, P50 %s, P90 %s commerçants au mois 60 ;"
              " probabilité d'atteindre %s : %s ; trésorerie sous zéro dans %s des tirages." % (
                  results["mc_solo_title"], num(quantile(act2, 0.1)), num(quantile(act2, 0.5)), num(quantile(act2, 0.9)), num(target),
                  pct(sum(1 for a in act2 if a >= target) / float(len(act2))),
                  pct(sum(1 for r in mc2 if r["min_cash"] < 0) / float(len(mc2)))), ""]

    tor, base_active = results["tornado"]
    L += ["## 5. Ce qui pèse le plus (sensibilités sur « %s », %s commerçants au mois 60)" % (results["mc_title"], num(base_active)), "",
          "| hypothèse | valeur basse → haute | commerçants M60 | point bas de trésorerie |", "| --- | --- | --- | --- |"]
    for t in tor:
        L.append("| %s | %s → %s | %s → %s | %s → %s |" % (
            t["name"], t["low"], t["high"], num(t["active_low"]), num(t["active_high"]), eur(t["cash_low"]), eur(t["cash_high"])))
    L.append("")

    tg = results["target_solve"]
    L += ["## 6. Ce qu'il faudrait pour %s commerçants" % num(target), ""]
    for t in tg:
        if t["k"] is None:
            why = {"bootstrap": "les règles d'autofinancement (embauches et publicité payées par le chiffre d'affaires)"
                                " plafonnent la croissance, quel que soit le budget prévu",
                   "no_paid": "il n'y a aucun canal payant à augmenter : le fondateur seul et le bouche-à-oreille ne"
                              " suffisent pas",
                   "saturation": "la saturation du marché bloque avant"}[t["why"]]
            L.append("- **%s** : objectif hors d'atteinte, car %s." % (t["title"], why))
        else:
            s = t["summary"]
            L.append("- **%s** : il faut multiplier les commerciaux et la publicité par **%s** → %d commerciaux au mois 60,"
                     " %s de publicité par mois en fin de période ; point bas de trésorerie %s (levées comprises) ;"
                     " EBITDA cumulé %s." % (t["title"], ("%.2f" % t["k"]).replace(".", ","), s["reps_m60"], eur(t["ads_end"]),
                                              eur(s["min_cash"]), eur(s["ebitda_5y"])))
    L += ["", "Repère sans modèle : au régime de croisière, le nombre de commerçants actifs vaut les nouveaux commerçants par"
          " mois divisés par la résiliation mensuelle. Pour 10 000 actifs il faut donc environ **400 nouveaux payants par mois"
          " avec 4 % de résiliation, 250 avec 2,5 %, 150 avec 1,5 %**, en continu.", ""]

    sc = results["infra_of"]
    L += ["## 7. Le produit à cette échelle (scénario « %s », mois 60)" % sc[0], "",
          "- %s cartes clients, %s tampons par jour, environ %s événements d'outbox par jour (mises à jour Apple, Google,"
          " notifications)." % (num(sc[1]["cards_m60"]), num(sc[1]["stamps_per_day_m60"]), num(sc[1]["outbox_per_day_m60"])),
          "- %s lignes dans `transactions` cumulées sur 5 ans (journal immuable, jamais purgé) : prévoir le partitionnement"
          " mensuel et une taille de calcul Supabase supérieure." % num(sc[1]["stamps_5y"]), ""]
    return "\n".join(L) + "\n"


def run(cfg):
    base = cfg["base"]
    results = {"scenarios": {}}
    for name, sc in cfg["scenarios"].items():
        p = merge(base, sc.get("params", {}))
        rows = simulate(p)
        results["scenarios"][name] = (sc, summarize(p, rows), rows)

    vref_name = cfg["variants_of"]
    vref = merge(base, cfg["scenarios"][vref_name].get("params", {}))
    results["variants_of_title"] = cfg["scenarios"][vref_name].get("title", vref_name)
    results["variants_ref"] = summarize(vref, simulate(vref))
    results["variants"] = []
    for v in cfg["variants"]:
        p = merge(vref, v["params"])
        results["variants"].append({"title": v["title"], "summary": summarize(p, simulate(p))})

    panel = panel_acceptance(cfg.get("panel_answers", "founder/panel/answers"))
    results["panel_n"] = len(panel)
    if panel:
        a29 = acceptance(panel, base["prices"]["ess_m"])
        results["prices"] = []
        damping = cfg.get("price_elasticity_damping", 1.0)
        floor = 1.0 / len(panel)  # évite un facteur nul ou infini quand personne n'accepte un prix
        for ess, pro in cfg["price_tests"]:
            acc = acceptance(panel, ess)
            f = (max(acc, floor) / max(a29, floor)) ** damping
            p = copy.deepcopy(vref)
            p["prices"].update({"ess_m": ess, "pro_m": pro, "ess_a": round(ess * 12 * 0.83 / 12, 2), "pro_a": round(pro * 12 * 0.8 / 12, 2)})
            for k in ("trial_conv", "visit_to_paid", "rep_paid_month", "ads_conv"):
                p["acquisition"][k] *= f
            p["acquisition"]["partners"]["conv"] *= f
            results["prices"].append({"ess": ess, "pro": pro, "accept": acc, "summary": summarize(p, simulate(p))})

    mc_name = cfg["monte_carlo"]["scenario"]
    pmc = merge(base, cfg["scenarios"][mc_name].get("params", {}))
    results["mc_title"] = cfg["scenarios"][mc_name].get("title", mc_name)
    results["monte_carlo"] = monte_carlo(pmc, cfg["monte_carlo"]["spec"], cfg["monte_carlo"]["n"], cfg["monte_carlo"]["seed"])
    solo = cfg["monte_carlo"].get("also")
    if solo:
        ps = merge(base, cfg["scenarios"][solo].get("params", {}))
        results["mc_solo_title"] = cfg["scenarios"][solo].get("title", solo)
        results["mc_solo"] = monte_carlo(ps, cfg["monte_carlo"]["spec"], cfg["monte_carlo"]["n"], cfg["monte_carlo"]["seed"] + 1)
    results["tornado"] = tornado(pmc, cfg["tornado"])

    results["target_solve"] = []
    for item in cfg["solve_for"]:
        item = item if isinstance(item, dict) else {"scenario": item}
        name = item["scenario"]
        p = merge(base, cfg["scenarios"][name].get("params", {}))
        if item.get("drop_bootstrap"):
            p.pop("bootstrap", None)
        k = solve_target(p, base.get("target", 10000))
        paid = any(v for _, v in p["acquisition"]["reps"]) or any(v for _, v in p["acquisition"]["ads_budget"])
        entry = {"title": item.get("title", cfg["scenarios"][name].get("title", name)), "k": k,
                 "why": "bootstrap" if p.get("bootstrap") else ("no_paid" if not paid else "saturation")}
        if k is not None:
            q = scale_paid(p, k)
            entry["summary"] = summarize(q, simulate(q))
            entry["ads_end"] = step(q["acquisition"]["ads_budget"], q["months"])
        results["target_solve"].append(entry)
    inf = cfg.get("infra_of", mc_name)
    results["infra_of"] = (cfg["scenarios"][inf].get("title", inf), results["scenarios"][inf][1])
    return results


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("config")
    ap.add_argument("--out", help="rapport markdown")
    ap.add_argument("--json", help="séries mensuelles et synthèses (pour les graphiques)")
    a = ap.parse_args(argv)
    with open(a.config, encoding="utf-8") as fh:
        cfg = json.load(fh)
    results = run(cfg)
    text = report(cfg, results)
    if a.out:
        with open(a.out, "w", encoding="utf-8") as fh:
            fh.write(text)
        print("écrit %s" % a.out)
    else:
        sys.stdout.write(text)
    if a.json:
        dump = {"scenarios": {n: {"title": sc.get("title", n), "summary": s, "months": rows}
                              for n, (sc, s, rows) in results["scenarios"].items()},
                "variants": results["variants"], "variants_ref": results["variants_ref"], "prices": results.get("prices"),
                "monte_carlo": {"title": results["mc_title"], "active": [r["active"] for r in results["monte_carlo"]],
                                "min_cash": [r["min_cash"] for r in results["monte_carlo"]]},
                "monte_carlo_solo": {"title": results.get("mc_solo_title"), "active": [r["active"] for r in results.get("mc_solo", [])]},
                "tornado": results["tornado"][0], "target_solve": results["target_solve"]}
        with open(a.json, "w", encoding="utf-8") as fh:
            json.dump(dump, fh, ensure_ascii=False, indent=1, default=float)
        print("écrit %s" % a.json)
    return 0


if __name__ == "__main__":
    sys.exit(main())
