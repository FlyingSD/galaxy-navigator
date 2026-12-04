<?php
// CORS proxy for NASA Exoplanet Archive TAP API
// Only allows requests from our domain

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

// Forward all query params to Exoplanet Archive
$query_string = $_SERVER['QUERY_STRING'] ?? '';
if (empty($query_string)) {
    http_response_code(400);
    echo json_encode(['error' => 'Missing query parameters']);
    exit;
}

$url = 'https://exoplanetarchive.ipac.caltech.edu/TAP/sync?' . $query_string;

$ctx = stream_context_create([
    'http' => [
        'timeout' => 15,
        'user_agent' => 'MilkyWay-Explorer/1.0',
    ],
]);

$response = @file_get_contents($url, false, $ctx);

if ($response === false) {
    http_response_code(502);
    echo json_encode(['error' => 'Upstream request failed']);
    exit;
}

echo $response;
