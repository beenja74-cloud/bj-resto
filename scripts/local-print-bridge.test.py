import base64
import importlib.util
import json
import socket
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from http.server import ThreadingHTTPServer

spec = importlib.util.spec_from_file_location("bridge", Path(__file__).resolve().parents[1] / "public/downloads/local-print-bridge.py")
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)


class PrintBridgeTest(unittest.TestCase):
    def test_only_configured_printer_is_allowed(self):
        job = json.dumps({"host": "192.168.1.100", "port": 9100, "encoding": "base64", "data": "SG9sYQ=="})
        self.assertEqual(bridge.decode_job(job, {("192.168.1.100", 9100)})[1], b"Hola")
        with self.assertRaises(PermissionError):
            bridge.decode_job(job, {("192.168.1.101", 9100)})

    def test_rejects_public_and_loopback_printer_addresses(self):
        for target in ["8.8.8.8:9100", "127.0.0.1:9100", "0.0.0.0:9100", "169.254.1.2:9100", "192.168.1.100:0"]:
            with self.assertRaises(ValueError):
                bridge.printer_target(target)

    def test_rejects_oversized_job(self):
        job = json.dumps({"host": "192.168.1.100", "port": 9100, "encoding": "base64", "data": base64.b64encode(b"x" * 65537).decode()})
        with self.assertRaises(ValueError):
            bridge.decode_job(job, {("192.168.1.100", 9100)})

    def test_authenticated_http_to_tcp_flow_and_rejections(self):
        printer = socket.socket()
        printer.bind(("127.0.0.1", 0))
        printer.listen(1)
        printer.settimeout(5)
        target = printer.getsockname()
        received = []
        def collect():
            conn, _ = printer.accept()
            with conn:
                received.append(conn.recv(100))
        reader = threading.Thread(target=collect)
        reader.start()
        token = "test-device-pairing-token-32-characters"
        server = ThreadingHTTPServer(("127.0.0.1", 0), bridge.handler_for(token, {"https://bjresto.lovable.app"}, {target}))
        worker = threading.Thread(target=server.serve_forever)
        worker.start()
        try:
            url = f"http://127.0.0.1:{server.server_port}/print"
            payload = json.dumps({"host": target[0], "port": target[1], "encoding": "base64", "data": base64.b64encode(b"COMANDA M1\n").decode()}).encode()
            for origin, auth, status in [("https://other.example", token, 403), ("https://bjresto.lovable.app", "wrong", 401)]:
                req = urllib.request.Request(url, data=payload, headers={"Origin": origin, "Authorization": "Bearer " + auth, "Content-Type": "application/json"})
                with self.assertRaises(urllib.error.HTTPError) as error:
                    urllib.request.urlopen(req)
                self.assertEqual(error.exception.code, status)
            req = urllib.request.Request(url, data=payload, headers={"Origin": "https://bjresto.lovable.app", "Authorization": "Bearer " + token, "Content-Type": "application/json"})
            with urllib.request.urlopen(req) as res:
                self.assertEqual(res.status, 202)
            reader.join(5)
            self.assertEqual(received, [b"COMANDA M1\n"])
        finally:
            server.shutdown()
            server.server_close()
            worker.join()
            printer.close()


if __name__ == "__main__":
    unittest.main()