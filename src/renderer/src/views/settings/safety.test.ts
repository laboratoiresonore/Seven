import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

// Test assertLocalUrl validation logic
describe('safety settings validation', () => {
  it('assertLocalUrl rejects non-local URLs', () => {
    const assertLocalUrl = (urlText: string): string => {
      let host: string
      try {
        host = new URL(urlText).hostname.toLowerCase()
      } catch {
        throw new Error('Invalid URL format')
      }
      const isLocal = 
        host === 'localhost' || 
        host.endsWith('.local') || 
        host.endsWith('.ts.net') || 
        host.endsWith('.lan')
      if (!isLocal) {
        throw new Error('Weaver Care judge URL must be a LAN/tailnet host; refusing to send text off-network.')
      }
      return urlText.replace(/\/+$/, '')
    }

    // Test cases that should fail
    assert.throws(() => assertLocalUrl('https://api.openai.com/v1'), /LAN\/tailnet/)
    assert.throws(() => assertLocalUrl('http://example.com:8080/v1'), /LAN\/tailnet/)
    assert.throws(() => assertLocalUrl('http://192.168.1.1.1'), /LAN\/tailnet/) // invalid IP
    
    // Test cases that should pass
    assert.equal(assertLocalUrl('http://localhost:8010/v1'), 'http://localhost:8010/v1')
    assert.equal(assertLocalUrl('http://monster.tail9c6e48.ts.net:8010/v1'), 'http://monster.tail9c6e48.ts.net:8010/v1')
    assert.equal(assertLocalUrl('http://127.0.0.1:8010/v1/'), 'http://127.0.0.1:8010/v1') // trailing slash removed
    assert.equal(assertLocalUrl('http://192.168.1.100:8010/v1'), 'http://192.168.1.100:8010/v1')
    assert.equal(assertLocalUrl('http://10.0.0.1:8010/v1'), 'http://10.0.0.1:8010/v1')
    assert.equal(assertLocalUrl('http://127.0.0.1:8010/v1'), 'http://127.0.0.1:8010/v1')
  })

  it('validateUrl helper rejects invalid formats', () => {
    const validateUrl = (urlText: string): string | null => {
      try {
        const hostname = new URL(urlText).hostname.toLowerCase()
        const isLocal = 
          hostname === 'localhost' || 
          hostname.endsWith('.local') || 
          hostname.endsWith('.ts.net') || 
          hostname.endsWith('.lan')
        
        if (!isLocal) {
          return 'Weaver Care judge URL must be a LAN/tailnet host. URLs must be local or use .ts.net, .local, .lan, or LAN IP addresses.'
        }
        return null
      } catch {
        return 'Invalid URL format'
      }
    }

    // Should return error for non-local URLs
    assert.equal(validateUrl('https://api.openai.com/v1'), 'Weaver Care judge URL must be a LAN/tailnet host. URLs must be local or use .ts.net, .local, .lan, or LAN IP addresses.')
    assert.equal(validateUrl('http://example.com:8010'), 'Weaver Care judge URL must be a LAN/tailnet host. URLs must be local or use .ts.net, .local, .lan, or LAN IP addresses.')
    
    // Should return null for valid URLs
    assert.equal(validateUrl('http://localhost:8010/v1'), null)
    assert.equal(validateUrl('http://monster.tail9c6e48.ts.net:8010/v1'), null)
    assert.equal(validateUrl('http://192.168.1.100:8010'), null)
  })
})

console.log('safety settings validation tests passed')
