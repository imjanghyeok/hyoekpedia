package com.imjanghyeog.knowledgeos.admin.cli;

import java.io.Console;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

/** Hash generation deliberately does not start Spring or read application credentials. */
public final class OwnerPasswordHash {
    private OwnerPasswordHash() {}

    public static void main(String[] args) throws Exception {
        char[] password;
        if (args.length == 1 && "--stdin".equals(args[0])) {
            byte[] bytes = System.in.readNBytes(75);
            if (bytes.length > 74) {
                Arrays.fill(bytes, (byte) 0);
                throw new IllegalArgumentException("Password exceeds 72 UTF-8 bytes");
            }
            String input =
                    StandardCharsets.UTF_8
                            .newDecoder()
                            .decode(java.nio.ByteBuffer.wrap(bytes))
                            .toString();
            Arrays.fill(bytes, (byte) 0);
            if (input.endsWith("\n")) {
                input = input.substring(0, input.length() - 1);
            }
            if (input.endsWith("\r")) {
                input = input.substring(0, input.length() - 1);
            }
            password = input.toCharArray();
        } else if (args.length == 0) {
            Console console = System.console();
            if (console == null) {
                throw new IllegalArgumentException("Use a terminal or explicit --stdin input");
            }
            password = console.readPassword("Owner password: ");
            char[] confirmation = console.readPassword("Confirm password: ");
            boolean same = Arrays.equals(password, confirmation);
            if (confirmation != null) {
                Arrays.fill(confirmation, '\0');
            }
            if (!same) {
                if (password != null) {
                    Arrays.fill(password, '\0');
                }
                throw new IllegalArgumentException("Passwords differ");
            }
        } else {
            throw new IllegalArgumentException(
                    "No password arguments accepted; use terminal or --stdin");
        }
        try {
            if (password == null
                    || password.length < 16
                    || password.length > 72
                    || new String(password).getBytes(StandardCharsets.UTF_8).length > 72
                    || new String(password).contains("\n")
                    || new String(password).contains("\r")) {
                throw new IllegalArgumentException(
                        "Password requires 16 or more characters, at most 72 UTF-8 bytes, no newline");
            }
            System.out.println(new BCryptPasswordEncoder(12).encode(new String(password)));
        } finally {
            if (password != null) {
                Arrays.fill(password, '\0');
            }
        }
    }
}
