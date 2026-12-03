const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const definition = html.match(/function getVinFromBarcode\(rawValue\) \{[\s\S]*?\n        \}/);
assert.ok(definition, 'VIN barcode extraction function should exist in index.html');
const context = {};
vm.runInNewContext(`${definition[0]}; this.getVinFromBarcode = getVinFromBarcode;`, context);
const getVinFromBarcode = context.getVinFromBarcode;
const overlayStart = html.indexOf('        function buildSilhouetteSvg(');
const overlayEnd = html.indexOf('        function setCategoryFilter(', overlayStart);
assert.ok(overlayStart >= 0 && overlayEnd > overlayStart, 'Vehicle overlay renderer should exist in index.html');
const overlayContext = {
    state: { guideStyle: 'silhouette', outlinerLook: 'modern_sketch' },
    OUTLINER_LOOKS: [{
        id: 'modern_sketch',
        stroke: '#38bdf8',
        secondary: '#f8fafc',
        subtle: 'rgba(15,23,42,0.3)',
        accent: '#22d3ee',
        groundBracket: 'rgba(148,163,184,0.42)',
        fillTop: 'rgba(56,189,248,0.04)',
        dash: '',
        glow: false
    }],
    VEHICLE_GUIDE_SCALE: 1.177,
    VEHICLE_GUIDE_LANDSCAPE_SCALE: 1.15,
    window: { matchMedia: () => ({ matches: false }) }
};
vm.runInNewContext(
    `${html.slice(overlayStart, overlayEnd)}; this.buildSilhouetteSvg = buildSilhouetteSvg;`,
    overlayContext
);
const cleanSideOverlay = overlayContext.buildSilhouetteSvg('SUV', 'exterior_side', false);
const cleanFrontQuarterOverlay = overlayContext.buildSilhouetteSvg('SUV', 'exterior_34', false);
const cleanRearQuarterOverlay = overlayContext.buildSilhouetteSvg('SUV', 'exterior_rear', false);

const vin = '1HGCM82633A004352';

test('extracts an uninterrupted VIN from a barcode payload', () => {
    assert.equal(getVinFromBarcode(vin), vin);
});

test('extracts a VIN with spaces or hyphens between characters', () => {
    assert.equal(getVinFromBarcode('VIN: 1HG-CM8-26-33A-004-352'), vin);
});

test('rejects invalid VIN characters and VINs embedded in longer identifiers', () => {
    assert.equal(getVinFromBarcode('1HGCM82633A00435I'), '');
    assert.equal(getVinFromBarcode(`X${vin}`), '');
    assert.equal(getVinFromBarcode(`${vin}X`), '');
});

test('extracts labeled and compact VIN barcode payload variants', () => {
    assert.equal(getVinFromBarcode('VIN NO: 1HGCM82633A004352'), vin);
    assert.equal(getVinFromBarcode('VEHICLE IDENTIFICATION NUMBER 1HGCM82633A004352'), vin);
    assert.equal(getVinFromBarcode('1HGCM82633A004352\r\n'), vin);
    assert.equal(getVinFromBarcode('WMI=1HGCM82633A004352'), vin);
});

test('strips a leading Code 39 I prefix from the barcode payload', () => {
    assert.equal(getVinFromBarcode('I1HGCM82633A004352'), vin);
});

test('extracts the supplied WA1GCCFS6HR011411 door-jamb VIN', () => {
    assert.equal(getVinFromBarcode('IWA1GCCFS6HR011411'), 'WA1GCCFS6HR011411');
    assert.equal(getVinFromBarcode('WA1GCCFS6HR011411'), 'WA1GCCFS6HR011411');
});

test('OCR normalizes common VIN misreads and extracts the printed VIN', () => {
    assert.match(html, /function getVinFromOcrText/);
    assert.match(html, /replace\(\/O\/g, '0'\)/);
    assert.match(html, /replace\(\/I\/g, '1'\)/);
    assert.match(html, /VIN_OCR_SCRIPT_URL/);
    assert.match(html, /canvas\.width = 2400/);
    assert.match(html, /variants = \['normal', 'contrast', 'threshold'\]/);
});

test('scanner prefers VIN barcode formats and runs automatic frame decoding', () => {
    assert.match(html, /POSSIBLE_FORMATS/);
    assert.match(html, /CODE_128/);
    assert.match(html, /CODE_39/);
    assert.match(html, /PDF_417/);
    assert.match(html, /BarcodeDetector/);
    assert.match(html, /Capture & Decode/);
    assert.match(html, /captureVinFrameNow/);
    assert.doesNotMatch(html, /advanced:\s*\[\{\s*zoom/);
    assert.match(html, /function scheduleVinScannerAutoScan/);
    assert.match(html, /scheduleVinScannerAutoScan\(attempt\)/);
    assert.match(html, /async function decodeVinFrame\(automatic, attempt\)/);
    assert.match(html, /video\.srcObject = stream;\s*await video\.play\(\)/);
    assert.match(html, /const crops = automatic\s*\?[\s\S]*?frameWidth/);
    assert.match(html, /if \(!automatic\) \{\s*try \{\s*await loadVinOcrLibrary\(\)/);
    assert.match(html, /if \(state\.vinScannerAutoTimer\) \{\s*clearTimeout\(state\.vinScannerAutoTimer\)/);
    assert.match(html, /function prepareVinScannerAudio/);
    assert.match(html, /function playVinScannerDetectionSound/);
    assert.match(html, /function completeVinScannerDetection/);
    assert.match(html, /prepareVinScannerAudio\(\);/);
    assert.match(html, /completeVinScannerDetection\(vin\)/);
    assert.match(html, /getOrientedCameraFrame\(video, state\.cameraVideoRotation\)/);
    assert.match(html, /barcode crops/);
});

test('VIN scanner includes three flashlight modes and landscape safe areas', () => {
    assert.match(html, /id="vin-flash-off"/);
    assert.match(html, /id="vin-flash-on"/);
    assert.match(html, /id="vin-flash-auto"/);
    assert.match(html, /setVinScannerTorchMode/);
    assert.match(html, /vinScannerTorchMode/);
    assert.match(html, /@media \(orientation: landscape\)[\s\S]*?#vin-scanner-panel/);
    assert.match(html, /env\(safe-area-inset-(top|bottom)/);
    assert.match(html, /handleVinScannerViewfinderTap/);
    assert.match(html, /applyVinScannerAutoFocus/);
    assert.match(html, /id="vin-scanner-header"/);
    assert.match(html, /id="vin-scanner-content"/);
    assert.match(html, /id="vin-scanner-actions"/);
    assert.match(html, /#vin-scanner-panel[\s\S]*?height:\s*calc\(100dvh/);
});

test('exterior guide defaults to a clean outline with simplified wheel markers', () => {
    assert.match(html, /outlinerLook: 'modern_sketch'/);
    assert.match(html, /id: 'modern_sketch', label: 'Clean Outline'/);
    assert.match(html, /<span id="guide-style-label">Car Sketch<\/span>/);
    assert.match(cleanSideOverlay, /SUV DRIVER SIDE PROFILE/);
    assert.doesNotMatch(cleanSideOverlay, /LOCK AXLE CROSSHAIRS/);
    assert.doesNotMatch(cleanSideOverlay, /x1="70" y1="154" x2="146" y2="154"/);
    assert.equal((cleanSideOverlay.match(/<circle cx="108" cy="154"/g) || []).length, 2);
    assert.equal((cleanSideOverlay.match(/<circle cx="312" cy="154"/g) || []).length, 2);
});

test('quarter-view overlay labels match the walkaround 2/4 angles', () => {
    assert.match(cleanFrontQuarterOverlay, /SUV DRIVER SIDE FRONT 2\/4/);
    assert.match(cleanRearQuarterOverlay, /SUV DRIVER SIDE REAR 2\/4/);
    assert.doesNotMatch(cleanFrontQuarterOverlay, /FRONT 3\/4/);
    assert.doesNotMatch(cleanRearQuarterOverlay, /REAR 3\/4/);
});
