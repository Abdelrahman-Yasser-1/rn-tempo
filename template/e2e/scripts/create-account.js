// Runs inside Maestro. Creates an account at the local backend, with a name that no earlier run has used.
output.username = 'person' + Date.now();
var response = http.post(BACKEND_URL + '/users/add', {
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    firstName: 'New',
    lastName: 'Person',
    username: output.username,
    email: output.username + '@example.com',
    password: 'first-pass-1',
  }),
});
if (!response.ok) {
  throw new Error('The backend did not create the account: ' + response.status);
}
