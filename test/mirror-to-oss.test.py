"""Run with python3 -I test/mirror-to-oss.test.py; no cloud access required."""
import base64
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest.mock import patch

# Stub the SDK at the boundary; production code is exercised with an in-memory S3.
boto3 = types.ModuleType('boto3')
config = types.ModuleType('botocore.config')
config.Config = lambda **kwargs: kwargs
with patch.dict(sys.modules, {'boto3': boto3, 'botocore': types.ModuleType('botocore'), 'botocore.config': config}):
    spec = importlib.util.spec_from_file_location('mirror', Path(__file__).resolve().parents[1] / 'scripts/mirror-to-oss.py')
    mirror = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mirror)


class FakeS3:
    def __init__(self, corrupt=False, corrupt_keys=()):
        self.objects = {}
        self.catalog = None
        self.corrupt = corrupt
        self.corrupt_keys = set(corrupt_keys)

    def upload_file(self, source, bucket, key, ExtraArgs):
        self.objects[key] = Path(source).read_bytes()

    def get_object(self, **kwargs):
        value = self.objects[kwargs['Key']]
        if self.corrupt or kwargs['Key'] in self.corrupt_keys:
            value += b'corruption'
        return {'Body': io.BytesIO(value)}

    def put_object(self, **kwargs):
        key = kwargs['Key']
        body = kwargs['Body']
        self.objects[key] = body
        if key.endswith('/catalog.json'):
            self.catalog = json.loads(body)


class MirrorTests(unittest.TestCase):
    def run_mirror(self, directory, client, version='0.13.2'):
        env = {name: 'fixture' for name in ['S3_ENDPOINT_URL', 'S3_REGION_NAME', 'S3_BUCKET_NAME', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY']}
        with patch.dict(os.environ, env), patch.object(boto3, 'client', return_value=client, create=True), patch.object(sys, 'argv', ['mirror', '--directory', directory, '--version', version, '--build-id', '123-1', '--source-sha', 'abc123']):
            return mirror.main()

    def populate(self, root):
        for filename in mirror.INSTALLERS.values():
            (Path(root) / filename).write_bytes(filename.encode())

    def test_missing_platform_does_not_upload_or_switch_catalog(self):
        with tempfile.TemporaryDirectory() as root:
            client = FakeS3()
            (Path(root) / next(iter(mirror.INSTALLERS.values()))).write_bytes(b'partial')
            self.assertEqual(self.run_mirror(root, client), 1)
            self.assertFalse(client.objects)
            self.assertIsNone(client.catalog)

    def test_bad_uploaded_bytes_never_switch_catalog(self):
        with tempfile.TemporaryDirectory() as root:
            self.populate(root)
            client = FakeS3(corrupt=True)
            with self.assertRaisesRegex(RuntimeError, 'catalog unchanged'):
                self.run_mirror(root, client)
            self.assertIsNone(client.catalog)

    def test_pengbao_revision_uses_short_public_version(self):
        with tempfile.TemporaryDirectory() as root:
            self.populate(root)
            client = FakeS3()
            self.assertEqual(self.run_mirror(root, client, '0.13.2+pengbao.1'), 0)
            self.assertEqual(client.catalog['version'], '0.13.2.1')
            for entry in client.catalog['platforms']:
                self.assertIn('0.13.2.1-123-1-', entry['filename'])
                self.assertNotIn('+', entry['filename'])

    def test_all_three_verified_then_catalog_published(self):
        with tempfile.TemporaryDirectory() as root:
            self.populate(root)
            client = FakeS3()
            self.assertEqual(self.run_mirror(root, client), 0)
            self.assertEqual(client.catalog['version'], '0.13.2')
            self.assertEqual(client.catalog['sourceSha'], 'abc123')
            self.assertEqual(len(client.catalog['platforms']), 3)
            for entry in client.catalog['platforms']:
                self.assertIn('0.13.2-123-1-', entry['filename'])
                self.assertEqual(len(entry['sha256']), 64)

    def test_windows_feed_encodes_revision_and_points_at_versioned_installer(self):
        with tempfile.TemporaryDirectory() as root:
            self.populate(root)
            client = FakeS3()
            self.assertEqual(self.run_mirror(root, client, '0.15.1+pengbao.10'), 0)
            windows_name = 'pengbao-ai-0.15.1.10-123-1-windows-x64-setup.exe'
            windows_bytes = (Path(root) / mirror.INSTALLERS['windows-x64']).read_bytes()
            digest = base64.b64encode(hashlib.sha512(windows_bytes).digest()).decode('ascii')
            feed = client.objects['pengbao/desktop/latest.yml'].decode('utf-8')
            self.assertIn('version: "0.15.1-pengbao.10"', feed)
            self.assertIn(f'- url: "{windows_name}"', feed)
            self.assertIn(f'sha512: "{digest}"', feed)
            self.assertIn(f'size: {len(windows_bytes)}', feed)
            self.assertEqual(client.objects['pengbao/desktop/versions.json'], b'{\n  "versions": []\n}\n')
            self.assertEqual(client.catalog['version'], '0.15.1.10')

    def test_corrupt_feed_upload_never_switches_catalog(self):
        with tempfile.TemporaryDirectory() as root:
            self.populate(root)
            client = FakeS3(corrupt_keys={'pengbao/desktop/latest.yml'})
            with self.assertRaisesRegex(RuntimeError, 'catalog unchanged'):
                self.run_mirror(root, client)
            self.assertIsNone(client.catalog)


if __name__ == '__main__':
    unittest.main()
