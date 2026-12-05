import { UpdateService } from './update.service';

describe('UpdateService (hosted fork)', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
    jest.restoreAllMocks();
  });

  it('UPDATE_CHECK=off never asks GitHub and reports no update', async () => {
    process.env.UPDATE_CHECK = 'off';
    delete process.env.UPDATER_URL;
    const f = jest.spyOn(global, 'fetch');
    const info = await new UpdateService().checkForUpdate();
    expect(f).not.toHaveBeenCalled();
    expect(info).toMatchObject({
      latestVersion: null,
      updateAvailable: false,
      releaseUrl: null,
    });
  });
});
