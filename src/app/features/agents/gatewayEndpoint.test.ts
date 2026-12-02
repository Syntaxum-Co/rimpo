import { describe, expect, it } from 'vitest';
import { workspaceGatewayBase } from './gatewayEndpoint';

const HOME = 'https://matrix.example.com';
const config = { homeserverUrl: HOME };
const web = { tauri: false, protocol: 'https:', hostname: 'chat.example.com' };
const tauri = { tauri: true, protocol: 'http:', hostname: 'tauri.localhost' };

describe('workspaceGatewayBase', () => {
  it('uses the same-origin proxy on a secure web origin', () => {
    expect(workspaceGatewayBase(config, HOME, web)).toBe('/rimpo-gateway/v1/workspace');
  });

  it('uses the configured public gateway URL under Tauri', () => {
    expect(
      workspaceGatewayBase(
        { ...config, gatewayUrl: 'https://chat.example.com/rimpo-gateway/' },
        HOME,
        tauri
      )
    ).toBe('https://chat.example.com/rimpo-gateway/v1/workspace');
  });

  it('is unavailable under Tauri without a gateway URL', () => {
    expect(workspaceGatewayBase(config, HOME, tauri)).toBeUndefined();
  });

  it('rejects a non-https gateway URL under Tauri', () => {
    expect(
      workspaceGatewayBase({ ...config, gatewayUrl: 'http://chat.example.com/x' }, HOME, tauri)
    ).toBeUndefined();
  });

  it('is unavailable when the homeserver does not match the configuration', () => {
    expect(workspaceGatewayBase(config, 'https://other.example.com', web)).toBeUndefined();
  });

  it('is unavailable on an insecure non-loopback web origin', () => {
    expect(
      workspaceGatewayBase(config, HOME, {
        tauri: false,
        protocol: 'http:',
        hostname: 'example.com',
      })
    ).toBeUndefined();
  });
});
