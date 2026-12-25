# PixelVault

## Run on Windows
1. Right-click the ZIP, choose Extract All.
2. Double-click `index.html` (Chrome or Edge). Or, with Python installed: open the folder, type `cmd` in the address bar, run `python -m http.server 8000`, open http://localhost:8000
The QR generator needs internet (one library from cdnjs). Everything else works offline.

## Publish with GitHub Pages
1. Create a public repository named `PixelVault` on github.com.
2. Add file > Upload files. Drag in the files (index.html must be at the top level), then Commit.
3. Settings > Pages > Deploy from a branch > `main`, `/ (root)` > Save.
4. After a few minutes open `https://YOUR-USERNAME.github.io/PixelVault/`

## Viva explanation
- The password and a random salt go through PBKDF2-SHA256 (600,000 rounds) to make a 256-bit key.
- AES-256-GCM encrypts the message with a random 12-byte nonce and produces a tag that detects wrong keys and tampering. The header is authenticated too.
- Payload: `PXVT` (4) | version (1) | salt (16) | nonce (12) | length (4) | ciphertext and tag.
- Each payload bit replaces the lowest bit of an R, G or B value. Capacity is width x height x 3 / 8 bytes, including 53 bytes of overhead.
- Output is PNG because it is lossless. Transparent areas become white.
- Extraction reads the header, checks the magic and length, then decrypts.
- The salt and nonce are not secret; the password is.

## Limitations
LSB hiding can be detected statistically. Resizing, editing or re-compression destroys data. Weak passwords can be guessed offline. No password recovery. Images are limited to 16 megapixels. The PDF is one page with ASCII text only.

## Future scope
Hide files, spread bits in a random order, public-key sharing, Argon2.

## Test report
Core tests were run in Node.js on raw pixel arrays. The rows marked "Chromium" were run in headless Chromium from a local file.

| Test case | Expected | Actual | Status |
|---|---|---|---|
| Encrypt, embed, extract, decrypt (Unicode) | Exact match | Exact match | Pass |
| Wrong password | Rejected | Rejected | Pass |
| Image without message | Error | Error | Pass |
| Altered payload | Rejected | Rejected | Pass |
| Oversized payload | Error | Error | Pass |
| Fresh salt and nonce | Different | Different | Pass |
| JavaScript syntax (script.js) | No errors | No errors | Pass |
| Upload, PNG download, re-upload, extract (Chromium) | Exact match | Exact match | Pass |
| Empty fields | Error shown | - | Not tested |
| Demo Mode | Works | - | Not tested |
| Navigation and buttons | Work | - | Not tested |
| PDF report after hide and after extract (Chromium) | 16 / 69 / 86,400 / 86,331 bytes | Same | Pass |
| Image analysis: plain image, after hide, output PNG, switch back (Chromium) | Sizes follow the loaded image | Same | Pass |
| Hide Message then Pixel Inspector, before/after values checked against PNG file (Chromium) | Match | Match | Pass |
| Download, extract and Demo Mode after inspector change (Chromium) | Work | Work | Pass |
| PDF report before any operation (Chromium) | Sizes marked not available | Same | Pass |
| QR generation | Scans | - | Not tested |
| Mobile layout | Fits | - | Not tested |
| Chrome and Edge | Works | - | Not tested |

Before the viva, run each "Not tested" row yourself and record the result.
