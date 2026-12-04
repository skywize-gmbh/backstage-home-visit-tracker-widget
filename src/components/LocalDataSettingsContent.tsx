import { useState, type ReactNode } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  Snackbar,
  Typography,
  makeStyles,
} from '@material-ui/core';
import { InfoCard } from '@backstage/core-components';
import { alertApiRef, useApi } from '@backstage/core-plugin-api';
import {
  useLocalDataResets,
  type LocalDataResetEntry,
} from '../localData/registry';

const useStyles = makeStyles(theme => ({
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(2),
    padding: theme.spacing(1.5, 0),
  },
  info: { flex: 1, minWidth: 0 },
  title: { fontWeight: 500 },
  desc: { color: theme.palette.text.secondary },
  empty: { padding: theme.spacing(2), color: theme.palette.text.secondary },
}));

/**
 * The shared "Local data" settings tab. Renders one row per registered
 * {@link LocalDataResetEntry}, plus a "Reset all" action. Plugins contribute
 * rows via `registerLocalDataReset` — this component owns no data itself.
 */
export const LocalDataSettingsContent = () => {
  const classes = useStyles();
  const entries = useLocalDataResets();
  const alertApi = useApi(alertApiRef);
  const [toast, setToast] = useState<string | undefined>();
  const [confirmOpen, setConfirmOpen] = useState(false);

  /**
   * Runs every action, even if an earlier one fails, and reports the ones that
   * failed. Resolves to `true` only if all of them succeeded.
   */
  const runEntries = async (list: LocalDataResetEntry[]): Promise<boolean> => {
    // Promise.resolve().then() also catches synchronous throws.
    const results = await Promise.allSettled(
      list.map(entry => Promise.resolve().then(() => entry.action())),
    );
    const failed = list.filter((_, i) => results[i].status === 'rejected');
    if (failed.length > 0) {
      alertApi.post({
        severity: 'error',
        message: `Could not clear: ${failed.map(e => e.title).join(', ')}.`,
      });
      return false;
    }
    return true;
  };

  const run = (entry: LocalDataResetEntry) => async () => {
    if (await runEntries([entry])) {
      setToast(entry.successMessage ?? `${entry.title} cleared.`);
    }
  };

  const resetAll = async () => {
    setConfirmOpen(false);
    if (await runEntries(entries)) setToast('All local data reset.');
  };

  const renderRow = (entry: LocalDataResetEntry): ReactNode => (
    <Box key={entry.id} className={classes.row}>
      <Box className={classes.info}>
        <Typography variant="body1" className={classes.title}>
          {entry.title}
        </Typography>
        <Typography variant="body2" className={classes.desc}>
          {entry.description}
        </Typography>
      </Box>
      <Button variant="outlined" size="small" onClick={run(entry)}>
        {entry.buttonLabel ?? 'Clear'}
      </Button>
    </Box>
  );

  return (
    <Box>
      <InfoCard
        title="Local data"
        subheader="Stored in this browser only. Reload the page to see the effect."
      >
        {entries.length === 0 ? (
          <Typography variant="body2" className={classes.empty}>
            No local data is registered by any installed plugin.
          </Typography>
        ) : (
          <>
            {entries.map(renderRow)}
            <Divider />
            <Box className={classes.row}>
              <Box className={classes.info}>
                <Typography variant="body1" className={classes.title}>
                  Reset everything
                </Typography>
                <Typography variant="body2" className={classes.desc}>
                  Clear all of the above at once.
                </Typography>
              </Box>
              <Button
                variant="contained"
                size="small"
                color="secondary"
                onClick={() => setConfirmOpen(true)}
              >
                Reset all local data
              </Button>
            </Box>
          </>
        )}
      </InfoCard>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        aria-labelledby="local-data-reset-all-title"
      >
        <DialogTitle id="local-data-reset-all-title">
          Reset all local data?
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            This clears {entries.map(e => e.title).join(', ')} in this browser.
            It cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)}>Cancel</Button>
          <Button variant="contained" color="secondary" onClick={resetAll}>
            Reset all
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={4000}
        onClose={() => setToast(undefined)}
        message={toast}
      />
    </Box>
  );
};
