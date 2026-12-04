<?php
// CORS proxy for translation EN→BG with server-side file cache + Lingva fallback
// Flow: cache hit → return | cache miss → MyMemory → Lingva → cache + return

$allowed_origins = ['https://svetlinki.com', 'https://www.svetlinki.com'];
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';

if ($origin !== '' && !in_array($origin, $allowed_origins)) {
    http_response_code(403);
    echo json_encode(['error' => 'Forbidden']);
    exit;
}

header('Access-Control-Allow-Origin: ' . ($origin ?: 'https://svetlinki.com'));
header('Access-Control-Allow-Methods: GET');
header('Content-Type: application/json; charset=utf-8');

// ── Parse request ──
$text = $_GET['q'] ?? '';
$langpair = $_GET['langpair'] ?? 'en|bg';

if (empty($text)) {
    http_response_code(400);
    echo json_encode(['error' => 'Missing q parameter']);
    exit;
}

// ── Cache setup ──
$cacheDir = __DIR__ . '/../.translation-cache';
if (!is_dir($cacheDir)) {
    mkdir($cacheDir, 0755, true);
}
$cacheKey = md5($text . '|' . $langpair);
$cacheFile = $cacheDir . '/' . $cacheKey . '.json';

// ── Cache hit → return immediately ──
if (file_exists($cacheFile)) {
    $cached = file_get_contents($cacheFile);
    if ($cached !== false) {
        echo $cached;
        exit;
    }
}

// ── Helper: HTTP GET with timeout ──
function httpGet(string $url, int $timeout = 10): ?string {
    $ctx = stream_context_create([
        'http' => [
            'timeout' => $timeout,
            'user_agent' => 'MilkyWay-Explorer/1.0',
            'ignore_errors' => true,
        ],
    ]);
    $response = @file_get_contents($url, false, $ctx);
    return ($response !== false) ? $response : null;
}

// ── Source 1: MyMemory ──
$translated = null;
$source = null;

$mmUrl = 'https://api.mymemory.translated.net/get?q=' . urlencode($text) . '&langpair=' . urlencode($langpair);
$mmRaw = httpGet($mmUrl);

if ($mmRaw !== null) {
    $mmData = json_decode($mmRaw, true);
    $mmText = $mmData['responseData']['translatedText'] ?? '';
    $mmStatus = $mmData['responseStatus'] ?? 0;

    if ($mmStatus === 200 && !preg_match('/MYMEMORY WARNING|PLEASE CONTACT/i', $mmText)) {
        $translated = $mmText;
        $source = 'mymemory';
    }
}

// ── Source 2: Lingva (free Google Translate proxy) ──
if ($translated === null) {
    // langpair is "en|bg" → extract source/target
    $parts = explode('|', $langpair);
    $srcLang = $parts[0] ?? 'en';
    $tgtLang = $parts[1] ?? 'bg';

    $lingvaInstances = [
        'https://lingva.ml',
        'https://lingva.thedaviddelta.com',
    ];

    foreach ($lingvaInstances as $instance) {
        $lingvaUrl = $instance . '/api/v1/' . $srcLang . '/' . $tgtLang . '/' . urlencode($text);
        $lingvaRaw = httpGet($lingvaUrl, 8);
        if ($lingvaRaw !== null) {
            $lingvaData = json_decode($lingvaRaw, true);
            if (!empty($lingvaData['translation'])) {
                $translated = $lingvaData['translation'];
                $source = 'lingva';
                break;
            }
        }
    }
}

// ── Build response (same shape as MyMemory so JS code doesn't change) ──
if ($translated !== null) {
    $response = json_encode([
        'responseStatus' => 200,
        'responseData' => ['translatedText' => $translated],
        'source' => $source,
    ], JSON_UNESCAPED_UNICODE);

    // Save to cache
    file_put_contents($cacheFile, $response, LOCK_EX);

    echo $response;
} else {
    // Both sources failed — return original text (JS handles this gracefully)
    echo json_encode([
        'responseStatus' => 200,
        'responseData' => ['translatedText' => $text],
        'source' => 'passthrough',
    ], JSON_UNESCAPED_UNICODE);
}
