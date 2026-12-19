local kumo = require 'kumo'

local TRUSTED_HOSTS = {
  '127.0.0.0/8',
  '::1/128',
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
}

kumo.on('init', function()
  kumo.configure_accounting_db_path('/var/spool/kumomta/accounting.db')

  kumo.define_spool {
    name = 'data',
    path = '/var/spool/kumomta/data',
  }

  kumo.define_spool {
    name = 'meta',
    path = '/var/spool/kumomta/meta',
  }

  kumo.configure_local_logs {
    log_dir = '/var/log/kumomta',
    max_segment_duration = '1 hour',
  }

  kumo.start_http_listener {
    listen = '0.0.0.0:8000',
    trusted_hosts = TRUSTED_HOSTS,
  }

  kumo.start_esmtp_listener {
    listen = '0.0.0.0:2525',
    relay_hosts = TRUSTED_HOSTS,
  }
end)

kumo.on('get_listener_domain', function(domain, listener, conn_meta)
  return kumo.make_listener_domain {
    relay_to = true,
  }
end)

local function apply_dkim_if_configured(msg)
  local sender = msg:from_header()
  if not sender or not sender.domain then
    return
  end

  local selector = os.getenv('KUMOMTA_DKIM_SELECTOR') or 'default'
  local key_path = string.format('/opt/kumomta/etc/dkim/%s/%s.key', sender.domain, selector)
  local f = io.open(key_path, 'r')
  if f then
    f:close()
    local signer = kumo.dkim.rsa_sha256_signer {
      domain = sender.domain,
      selector = selector,
      headers = { 'From', 'To', 'Subject', 'Date', 'Message-ID' },
      key = key_path,
    }
    msg:dkim_sign(signer)
  end
end

kumo.on('http_message_generated', function(msg)
  apply_dkim_if_configured(msg)
end)

kumo.on('smtp_server_message_received', function(msg)
  apply_dkim_if_configured(msg)
end)
