def crc(d):
    c = 0xFFFF
    for b in d:
        c ^= b
        for _ in range(8):
            c = (c >> 1) ^ 0xA001 if c & 1 else c >> 1
    return c

def quadro_set(pid, valor):
    corpo = bytes([0x80, 0x07, 0x03]) + pid.to_bytes(2, "big") + valor.to_bytes(2, "big")
    return corpo + crc(corpo).to_bytes(2, "big")
