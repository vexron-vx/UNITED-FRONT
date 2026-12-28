#!/data/data/com.termux/files/usr/bin/bash
cd "$HOME/nabard" || exit 1
pkill -f "http.server"  2>/dev/null
python -c "import http.server as h
class R(h.SimpleHTTPRequestHandler):
    def end_headers(s):
        s.send_header('Cache-Control','no-cache');super().end_headers()
h.ThreadingHTTPServer(('127.0.0.1',8080),R).serve_forever()" >/dev/null 2>&1 &
sleep 1
echo "بازی اجرا شد. اگر مرورگر خودش باز نشد، در Chrome این را باز کن:"
echo "   http://127.0.0.1:8080"
termux-open-url "http://127.0.0.1:8080" 2>/dev/null
echo "برای بستن بازی: Ctrl+C"
wait
