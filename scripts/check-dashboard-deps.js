#!/usr/bin/env node
/* scripts/check-dashboard-deps.js
 *
 * 静态检查：读取 dashboard/lib/deps.manifest.json 作为唯一真源，
 * 验证每个 HTML 页面中 <script src="..."> 的加载顺序是否满足：
 *   1. 每个脚本加载时，它 requires 的所有符号都已被前序脚本 provides
 *   2. 每个页面都加载了 manifest 中 pages.required 列出的所有必需脚本
 *   3. HTML 中没有加载 manifest 未声明的脚本
 *
 * 使用方式：
 *   node scripts/check-dashboard-deps.js
 *   或 npm run check-dashboard-deps
 *
 * 退出码：
 *   0 —— 全部通过
 *   1 —— 发现不一致（会打印详细差异）
 */

"use strict";

const fs = require("fs");
const path = require("path");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const MANIFEST_PATH = path.join(PROJECT_ROOT, "dashboard", "lib", "deps.manifest.json");
const LIB_DIR = path.join(PROJECT_ROOT, "dashboard", "lib");
const HTML_DIR = path.join(PROJECT_ROOT, "dashboard");

// ---------------------------------------------------------------------------
// 1. 加载 manifest（唯一真源）
// ---------------------------------------------------------------------------

function loadManifest() {
    if (!fs.existsSync(MANIFEST_PATH)) {
        console.error("✗  找不到 manifest 文件: " + MANIFEST_PATH);
        process.exit(1);
    }
    try {
        const content = fs.readFileSync(MANIFEST_PATH, "utf-8");
        const manifest = JSON.parse(content);
        if (!manifest.scripts || !manifest.pages) {
            console.error("✗  manifest 格式错误：缺少 scripts 或 pages 字段");
            process.exit(1);
        }
        return manifest;
    } catch (e) {
        console.error("✗  manifest JSON 解析失败: " + e.message);
        process.exit(1);
    }
}

// ---------------------------------------------------------------------------
// 2. 验证 manifest 中声明的脚本文件是否存在
// ---------------------------------------------------------------------------

function verifyManifestScripts(manifest) {
    const errors = [];
    const scripts = manifest.scripts;

    for (const name of Object.keys(scripts)) {
        const filePath = path.join(LIB_DIR, name);
        // CDN / 第三方脚本可能不在本地 lib/ 目录下，跳过文件存在性检查
        // 只检查 manifest 格式
        const meta = scripts[name];
        if (!meta.requires || !Array.isArray(meta.requires)) {
            errors.push("  ✗  manifest 中 " + name + " 的 requires 必须是数组");
        }
        if (!meta.provides || !Array.isArray(meta.provides)) {
            errors.push("  ✗  manifest 中 " + name + " 的 provides 必须是数组");
        }
    }

    // 检查 pages.required 中的脚本是否在 scripts 中声明
    for (const pageName of Object.keys(manifest.pages)) {
        const page = manifest.pages[pageName];
        if (!page.required || !Array.isArray(page.required)) {
            errors.push("  ✗  manifest 中 pages." + pageName + ".required 必须是数组");
            continue;
        }
        for (const scriptName of page.required) {
            if (!scripts[scriptName]) {
                errors.push("  ✗  pages." + pageName + ".required 中引用了未声明的脚本: " + scriptName);
            }
        }
    }

    return errors;
}

// ---------------------------------------------------------------------------
// 3. 从 HTML <head> 中提取 <script src="..."> 加载顺序
// ---------------------------------------------------------------------------

function extractScriptsFromHtml(htmlPath) {
    if (!fs.existsSync(htmlPath)) {
        return { error: "文件不存在" };
    }
    const content = fs.readFileSync(htmlPath, "utf-8");
    const headMatch = content.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
    if (!headMatch) {
        return { error: "找不到 <head> 标签" };
    }

    const srcRegex = /<script[^>]*\ssrc\s*=\s*["']([^"']+)["'][^>]*>/gi;
    const scripts = [];
    let m;
    while ((m = srcRegex.exec(headMatch[1])) !== null) {
        scripts.push(m[1]);
    }
    return { scripts };
}

function basenameOf(src) {
    const lastSlash = src.lastIndexOf("/");
    const file = lastSlash >= 0 ? src.slice(lastSlash + 1) : src;
    return file.split("?")[0].split("#")[0];
}

// ---------------------------------------------------------------------------
// 4. 核心校验：按 HTML 加载顺序逐脚本检查 requires 是否已满足
// ---------------------------------------------------------------------------

function checkHtmlFile(htmlFile, manifest) {
    const htmlPath = path.join(HTML_DIR, htmlFile);
    const result = extractScriptsFromHtml(htmlPath);

    if (result.error) {
        return { file: htmlFile, ok: false, errors: [result.error] };
    }

    const errors = [];
    const warnings = [];
    const available = new Set();       // 当前已加载脚本提供的所有符号
    const loadedBasenames = [];        // 本页面实际加载的脚本 basename
    const scripts = manifest.scripts;

    for (let i = 0; i < result.scripts.length; i++) {
        const src = result.scripts[i];
        const basename = basenameOf(src);
        loadedBasenames.push(basename);

        const meta = scripts[basename];
        if (!meta) {
            errors.push(
                "  ✗  [" + (i + 1) + "] 未知脚本: " + basename
                + "（已加载但未在 manifest 的 scripts 中声明，请更新 deps.manifest.json）"
            );
            continue;
        }

        // 检查 requires 是否都已满足
        const missing = meta.requires.filter(r => !available.has(r));
        if (missing.length > 0) {
            errors.push(
                "  ✗  [" + (i + 1) + "] " + basename
                + " 依赖尚未就绪: " + missing.join(", ")
                + "（这些符号应在此脚本之前被 provides）"
            );
        }

        // 记录本脚本 provides 的符号
        for (const p of meta.provides) {
            available.add(p);
        }
    }

    // 检查必需脚本是否都加载了
    const pageMeta = manifest.pages[htmlFile];
    if (pageMeta && pageMeta.required) {
        const loadedSet = new Set(loadedBasenames);
        const missingRequired = pageMeta.required.filter(r => !loadedSet.has(r));
        if (missingRequired.length > 0) {
            errors.push(
                "  ✗  缺少必需脚本: " + missingRequired.join(", ")
                + "（manifest pages." + htmlFile + ".required 中声明但未在 <head> 中加载）"
            );
        }
    }

    return {
        file: htmlFile,
        ok: errors.length === 0,
        errors,
        warnings,
        scripts: result.scripts,
        loadedBasenames
    };
}

// ---------------------------------------------------------------------------
// 5. 主流程
// ---------------------------------------------------------------------------

function main() {
    console.log("检查 dashboard/lib 依赖声明（manifest: deps.manifest.json）...\n");

    const manifest = loadManifest();

    // 5a. 验证 manifest 自身一致性
    console.log("--- manifest 自检验 ---");
    const manifestErrors = verifyManifestScripts(manifest);
    if (manifestErrors.length > 0) {
        manifestErrors.forEach(e => console.log(e));
        console.error("\nmanifest 校验失败，请修正后重试。");
        process.exit(1);
    }
    console.log("  ✓ manifest 格式正确，共 " + Object.keys(manifest.scripts).length + " 个脚本，"
                + Object.keys(manifest.pages).length + " 个页面\n");

    // 5b. 打印依赖图
    console.log("依赖图:");
    const allScriptNames = Object.keys(manifest.scripts).sort();
    for (const name of allScriptNames) {
        const meta = manifest.scripts[name];
        const reqStr = meta.requires.length ? meta.requires.join(", ") : "(无)";
        const provStr = meta.provides.length ? meta.provides.join(", ") : "(无)";
        console.log("  " + name);
        console.log("    requires: " + reqStr);
        console.log("    provides:  " + provStr);
    }
    console.log();

    // 5c. 检查每个 HTML 页面
    let allOk = true;
    const allLoaded = new Set();

    for (const htmlFile of Object.keys(manifest.pages)) {
        const result = checkHtmlFile(htmlFile, manifest);
        console.log("--- " + result.file + " ---");

        if (result.loadedBasenames) {
            for (const b of result.loadedBasenames) allLoaded.add(b);
        }

        if (result.ok) {
            const pageMeta = manifest.pages[htmlFile];
            const requiredCount = pageMeta && pageMeta.required ? pageMeta.required.length : 0;
            console.log("  ✓ 通过，加载顺序正确，" + requiredCount + " 个必需脚本均已加载");
            if (result.warnings && result.warnings.length > 0) {
                console.log("  提示:");
                result.warnings.forEach(w => console.log(w));
            }
            console.log("  实际加载顺序:");
            result.scripts.forEach((s, i) => {
                const b = basenameOf(s);
                const meta = manifest.scripts[b];
                const reqStr = meta && meta.requires.length
                    ? " [requires: " + meta.requires.join(",") + "]"
                    : "";
                console.log("    " + (i + 1) + ". " + s + reqStr);
            });
        } else {
            allOk = false;
            console.log("  ✗ 发现问题:");
            result.errors.forEach(e => console.log(e));
            if (result.warnings && result.warnings.length > 0) {
                console.log("  提示:");
                result.warnings.forEach(w => console.log(w));
            }
            if (result.scripts) {
                console.log("  实际加载顺序:");
                result.scripts.forEach((s, i) => console.log("    " + (i + 1) + ". " + s));
            }
        }
        console.log();
    }

    // 5d. 检查 manifest 中有哪些脚本从未在任何页面加载
    const neverLoaded = allScriptNames.filter(n => !allLoaded.has(n));
    if (neverLoaded.length > 0) {
        console.log("提示: 以下脚本在 manifest 中声明，但未在任何页面加载:");
        neverLoaded.forEach(n => console.log("  ⚠  " + n));
        console.log();
    }

    if (!allOk) {
        console.error("检查失败，请修正上述问题后重试。");
        process.exit(1);
    }

    console.log("全部通过 ✓");
}

main();
