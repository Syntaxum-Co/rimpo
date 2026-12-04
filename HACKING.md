# Developing Cinny

> [!TIP]
> We recommend using a version manager as versions change very quickly.
> You will likely need to switch between multiple Node.js versions based
> on the needs of different projects you're working on. [NVM-windows]
> on Windows and [nvm] on Linux/macOS are pretty good choices. Recommended
> nodejs version is Krypton LTS (v24.13.1).

[nvm-windows]: https://github.com/coreybutler/nvm-windows#installation--upgrades
[nvm]: https://github.com/nvm-sh/nvm

Execute the following commands to start a development server:

```sh
npm ci # Installs all dependencies
npm start # Serve a development version
```

To build the app:

```sh
npm run build # Compiles the app into the dist/ directory
```

To commit changes:

```sh
npm run commit
```

## Running with Docker

This repository includes a Dockerfile, which builds the application from
source and serves it with Nginx on port 80. To use this locally, you can
build the container like so:

```
docker build -t cinny:latest .
```

You can then run the container you've built with a command similar to this:

```
docker run -p 8080:80 cinny:latest
```

This will forward your `localhost` port 8080 to the container's port 80.
You can visit the app in your browser by navigating to `http://localhost:8080`.

## Phone UI smoke test

`tests/phone_smoke.py` drives the phone layout (390 x 844) with Playwright against a real
homeserver. CI runs it right after `tests/matrix_smoke.py`, with the same environment. To run
it locally:

1. Start Synapse on `127.0.0.1:8008` with the `matrixdotorg/synapse` image (generate a config
   with `server_name` `localhost` first, as its README describes) and register two users:

   ```sh
   docker exec <synapse-container> register_new_matrix_user -c /data/homeserver.yaml \
     --no-admin -u alice -p <password-1> http://localhost:8008
   docker exec <synapse-container> register_new_matrix_user -c /data/homeserver.yaml \
     --no-admin -u bob -p <password-2> http://localhost:8008
   ```

2. Serve the client: build the web image and run it on port 3000
   (`docker run -p 127.0.0.1:3000:80 <image>`), or run `npm start` and point the test at the
   dev server (`MATRIX_TEST_CLIENT=http://127.0.0.1:1420`).

3. Run the scenarios:

   ```sh
   export MATRIX_TEST_HOMESERVER=http://127.0.0.1:8008
   export MATRIX_TEST_USER_1=alice MATRIX_TEST_PASSWORD_1=<password-1>
   export MATRIX_TEST_USER_2=bob MATRIX_TEST_PASSWORD_2=<password-2>
   python -m pip install playwright==1.65.2 && python -m playwright install chromium
   python tests/phone_smoke.py
   ```

   `MATRIX_TEST_CLIENT` defaults to `http://127.0.0.1:3000`. Where Playwright's bundled
   Chromium does not start, use an installed browser instead, for example
   `MATRIX_TEST_BROWSER_CHANNEL=msedge` or `chrome`.

Scenarios live in the `SCENARIOS` list and run in order; each one signs in through `login()`.
`PHONE_SMOKE_ONLY=<scenario>` runs a single one, and `PHONE_SMOKE_SHOTS=<directory>` saves the
screenshots some scenarios take.

`verify_prompt` turns on secure messaging (cross-signing) for the second user from the desktop
settings, and resets it on later runs so it knows the recovery key. From then on every new
phone session of that user opens on "Protect this device"; `tests/matrix_smoke.py` checks the
account's keys and skips the prompt when it appears.

## Code formatting

We use [ESLint](https://eslint.org/) for clean and stylistically
consistent code syntax, so make sure your pull request follow it.

## Helpful links

- [BEM methodology](http://getbem.com/introduction/)
- [Atomic design](https://bradfrost.com/blog/post/atomic-web-design/)
- [Matrix JavaScript SDK documentation](https://matrix-org.github.io/matrix-js-sdk/index.html)
