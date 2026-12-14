#!/usr/bin/env python3
"""BJresto LAN print bridge. Run on the restaurant PC, never in cloud hosting.

Requires Python 3.10+, a trusted TLS certificate and BJRESTO_BRIDGE_TOKEN.
No cloud credentials are required. See impresion-local.md for setup.
"""
import argparse
import base64
import hmac
import ipaddress
import json
import os
import socket
import ssl
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MAX_BODY = 100_000
MAX_PRINT = 65_536


def printer_target(value):
    host, port = value.rsplit(":", 1)
    address = ipaddress.ip_address(host)
    if address.version != 4 or not address.is_private or address.is_loopback or address.is_unspecified or address.is_link_local:
        raise ValueError("Use una IP IPv4 privada de la ticketera")
    number = int(port)
    if not 1 <= number <= 65535:
        raise ValueError("Puerto inválido")
    return str(address), number


def decode_job(body, allowed):
    job = json.loads(body)
    if not isinstance(job, dict) or job.get("encoding") != "base64":
        raise ValueError("Formato inválido")
    # Exact configured addresses, not caller-controlled DNS or redirects.
    target = (job.get("host"), job.get("port"))
    if target not in allowed:
        raise PermissionError("Destino no autorizado")
    raw = base64.b64decode(job.get("data", ""), validate=True)
    if not raw or len(raw) > MAX_PRINT:
        raise ValueError("Tamaño inválido")
    return target, raw


def handler_for(token, origins, targets):
    gate = threading.BoundedSemaphore(1)

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass  # Never log tokens, documents, guest names or payloads.

        def setup(self):
            super().setup()
            self.connection.settimeout(6)

        def reply(self, status):
            self.send_response(status)
            origin = self.headers.get("Origin")
            if origin in origins:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_OPTIONS(self):
            if self.path != "/print" or self.headers.get("Origin") not in origins:
                self.reply(403)
                return
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
            # Older Chromium PNA; newer versions also require user approval.
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_POST(self):
            if self.path != "/print" or self.headers.get("Origin") not in origins:
                self.reply(403)
                return
            auth = self.headers.get("Authorization", "")
            if not hmac.compare_digest(auth.encode(), ("Bearer " + token).encode()):
                self.reply(401)
                return
            if self.headers.get("Content-Type", "").split(";")[0] != "application/json":
                self.reply(415)
                return
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size <= MAX_BODY:
                    self.reply(413)
                    return
                target, data = decode_job(self.rfile.read(size), targets)
            except PermissionError:
                self.reply(403)
                return
            except (ValueError, TypeError, KeyError, OSError):
                self.reply(400)
                return
            if not gate.acquire(blocking=False):
                self.reply(429)
                return
            try:
                with socket.create_connection(target, timeout=4) as printer:
                    printer.sendall(data)
                # Accepted by the socket, not proof of paper output.
                self.reply(202)
            except OSError:
                self.reply(502)
            finally:
                gate.release()

    return Handler


def main():
    parser = argparse.ArgumentParser(description="Puente HTTPS local BJresto")
    parser.add_argument("--bind", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=9443)
    parser.add_argument("--cert", required=True)
    parser.add_argument("--key", required=True)
    parser.add_argument("--origin", action="append", required=True)
    parser.add_argument("--printer", action="append", required=True, type=printer_target)
    args = parser.parse_args()
    token = os.environ.get("BJRESTO_BRIDGE_TOKEN", "")
    if len(token) < 32:
        parser.error("Configure BJRESTO_BRIDGE_TOKEN con al menos 32 caracteres aleatorios")
    from urllib.parse import urlsplit
    for origin in args.origin:
        url = urlsplit(origin)
        if url.scheme != "https" or not url.netloc or url.path or url.query or url.fragment or url.username or url.password:
            parser.error("Cada origen debe ser HTTPS exacto, sin ruta ni comodines")
    server = ThreadingHTTPServer((args.bind, args.port), handler_for(token, set(args.origin), set(args.printer)))
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls.minimum_version = ssl.TLSVersion.TLSv1_2
    tls.load_cert_chain(args.cert, args.key)
    server.socket = tls.wrap_socket(server.socket, server_side=True)
    print("Puente HTTPS activo; sin reintentos automáticos de impresión.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()