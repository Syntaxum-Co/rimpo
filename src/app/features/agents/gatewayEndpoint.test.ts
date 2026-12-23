import { describe, expect, it } from 'vitest';
import { nativeAgentManager, workspaceGatewayBase } from './gatewayEndpoint';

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

describe('nativeAgentManager', () => {
  const gateway = { base_url: 'https://chat.example.com/rimpo-gateway' };
  const announced = { 'm.homeserver': { base_url: `${HOME}/` }, 'com.rimpo.gateway': gateway };
  const found = { homeserverUrl: HOME, gatewayUrl: gateway.base_url };

  it('finds the Gateway the homeserver announces', () => {
    expect(nativeAgentManager(undefined, announced, HOME, tauri)).toEqual(found);
    // A build configured for another homeserver still works with this one.
    const other = { homeserverUrl: 'https://other.example.com', gatewayUrl: 'https://o.example' };
    expect(nativeAgentManager(other, announced, HOME, tauri)).toEqual(found);
  });

  it('keeps what the build was configured with, and leaves the web alone', () => {
    const own = { homeserverUrl: HOME, gatewayUrl: 'https://own.example.com' };
    expect(nativeAgentManager(own, announced, HOME, tauri)).toBe(own);
    expect(nativeAgentManager(undefined, announced, HOME, web)).toBeUndefined();
  });

  it('sends no token to a Gateway announced for another homeserver, or without https', () => {
    const elsewhere = { ...announced, 'm.homeserver': { base_url: 'https://other.example.com' } };
    expect(nativeAgentManager(undefined, elsewhere, HOME, tauri)).toBeUndefined();
    const plain = { ...announced, 'com.rimpo.gateway': { base_url: 'http://chat.example.com' } };
    expect(nativeAgentManager(undefined, plain, HOME, tauri)).toBeUndefined();
  });

  it('ignores an announcement that is missing or malformed', () => {
    [
      undefined,
      {},
      { ...announced, 'com.rimpo.gateway': null },
      { ...announced, 'com.rimpo.gateway': { base_url: 5 } },
      { ...announced, 'com.rimpo.gateway': { base_url: 'nonsense' } },
    ].forEach((discovery) =>
      expect(nativeAgentManager(undefined, discovery, HOME, tauri)).toBeUndefined()
    );
  });
});
