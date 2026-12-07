/**
 * cPanel "Setup Node.js App" startup file.
 *
 * Point the application's startup file at `app.js` and Passenger will run
 * this from the application root. Always run `npm run build` before
 * restarting the app because Passenger executes the compiled output in
 * `dist/`, not the TypeScript sources.
 */
require('./dist/src/server.js');
