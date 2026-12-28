// client/lib/screens/onboarding_screen.dart
// Dedicated first-run onboarding and authentication gate for Mission Control.
// Step 1: Enter and verify the FarWarn server address.
// Step 2: Sign in with Google or an Admin Key / Bearer Token.

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import '../services/alert_profile_service.dart';
import '../services/api_service.dart';
import '../services/auth_service.dart';
import '../services/push_service.dart';
import '../theme.dart';

import '../design_tokens.g.dart';

class OnboardingScreen extends StatefulWidget {
  final VoidCallback onCompleted;
  final Future<bool> Function()? onSignInWithGoogle;
  final Future<bool> Function()? onSyncCatalog;
  final Future<ServerVerifyResult> Function(String url)? onVerifyServer;

  const OnboardingScreen({
    super.key,
    required this.onCompleted,
    this.onSignInWithGoogle,
    this.onSyncCatalog,
    this.onVerifyServer,
  });

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final TextEditingController _urlController = TextEditingController();
  final TextEditingController _tokenController = TextEditingController();

  bool _advancedExpanded = false;
  bool _obscureToken = true;
  bool _isVerifying = false;
  bool _serverVerified = false;
  bool _googleAuthEnabled = true;
  String? _verifiedHost;
  String? _verifyMessage;
  bool _verifyIsError = false;

  bool _isBusy = false;
  bool _hasCompleted = false;
  String? _statusMessage;
  String? _urlError;
  bool _isError = false;
  int _initialCatalogRevision = 0;

  @override
  void initState() {
    super.initState();
    _initialCatalogRevision = ApiService.catalogRevision.value;
    _loadServerDefaults();

    AuthService.instance.authMessageNotifier.addListener(_onAuthMessageChanged);
    AuthService.instance.isSyncingNotifier.addListener(_onAuthSyncChanged);
    ApiService.catalogRevision.addListener(_onCatalogSynced);

    final existing = AuthService.instance.authMessageNotifier.value;
    if (AuthService.isErrorMessage(existing)) {
      _statusMessage = existing;
      _isError = true;
    }
  }

  @override
  void dispose() {
    AuthService.instance.authMessageNotifier
        .removeListener(_onAuthMessageChanged);
    AuthService.instance.isSyncingNotifier.removeListener(_onAuthSyncChanged);
    ApiService.catalogRevision.removeListener(_onCatalogSynced);
    _urlController.dispose();
    _tokenController.dispose();
    super.dispose();
  }

  Future<void> _loadServerDefaults() async {
    final url = await ApiService.getBaseUrl();
    final token = await ApiService.getAuthToken();
    if (!mounted) return;
    // Leave placeholder default empty so the user explicitly enters their server address.
    if (url.isNotEmpty && url != 'https://alerts.example.org') {
      _urlController.text = url;
    }
    _tokenController.text = token;
    // Auto-verify only if a real server URL was already saved.
    if (_urlController.text.trim().isNotEmpty) {
      await _handleVerifyServer();
    }
  }

  void _onAuthMessageChanged() {
    final msg = AuthService.instance.authMessageNotifier.value;
    if (!mounted || msg == null || msg.isEmpty || msg == 'Signed out') return;

    final isErr = AuthService.isErrorMessage(msg);
    setState(() {
      _statusMessage = msg;
      _isError = isErr;
      if (isErr) {
        _isBusy = false;
      }
    });
  }

  void _onAuthSyncChanged() {
    if (!mounted) return;
    final syncing = AuthService.instance.isSyncingNotifier.value;
    setState(() {
      _isBusy = syncing;
      if (syncing) {
        _isError = false;
        _statusMessage = 'Syncing facility catalog...';
      }
    });
  }

  void _onCatalogSynced() {
    if (!mounted || _hasCompleted) return;
    if (ApiService.catalogRevision.value > _initialCatalogRevision) {
      _completeOnboarding();
    }
  }

  void _completeOnboarding() {
    if (_hasCompleted || !mounted) return;
    _hasCompleted = true;
    setState(() => _isBusy = false);
    widget.onCompleted();
  }

  String _prepareUrlInput() {
    var raw = _urlController.text.trim();
    if (raw.isNotEmpty &&
        !raw.startsWith('http://') &&
        !raw.startsWith('https://')) {
      raw = 'https://$raw';
      _urlController.text = raw;
    }
    return raw;
  }

  Future<void> _handleVerifyServer() async {
    if (_isVerifying || _isBusy) return;
    final urlText = _prepareUrlInput();
    final err = ApiService.validateBaseUrl(urlText, allowEmpty: false);
    if (err != null) {
      setState(() {
        _urlError = err;
        _serverVerified = false;
        _verifiedHost = null;
        _verifyIsError = true;
        _verifyMessage = err;
      });
      return;
    }

    setState(() {
      _urlError = null;
      _isVerifying = true;
      _verifyIsError = false;
      _verifyMessage = 'Verifying server...';
    });

    final verifyFn = widget.onVerifyServer ?? ApiService.verifyServer;
    final result = await verifyFn(urlText);
    if (!mounted) return;

    if (result.ok) {
      await ApiService.setBaseUrl(result.normalizedUrl);
      if (!mounted) return;
      _urlController.text = result.normalizedUrl;
      setState(() {
        _isVerifying = false;
        _serverVerified = true;
        _verifiedHost = result.host;
        _googleAuthEnabled = result.googleAuthEnabled;
        _verifyIsError = false;
        _verifyMessage = result.message.isNotEmpty
            ? result.message
            : 'Verified ${result.host}';
        if (!result.googleAuthEnabled) {
          _advancedExpanded = true;
        }
      });
    } else {
      setState(() {
        _isVerifying = false;
        _serverVerified = false;
        _verifiedHost = null;
        _verifyIsError = true;
        _verifyMessage = result.message.isNotEmpty
            ? result.message
            : 'Could not verify server URL.';
      });
    }
  }

  Future<void> _handleSignOut() async {
    if (_isBusy) return;
    setState(() => _isBusy = true);
    try {
      await AuthService.instance.signOut();
    } finally {
      if (mounted) {
        _tokenController.clear();
        setState(() {
          _isBusy = false;
          _isError = false;
          _statusMessage = null;
        });
      }
    }
  }

  Future<void> _handleGoogleSignIn() async {
    if (_isBusy || !_serverVerified) return;

    setState(() {
      _isBusy = true;
      _isError = false;
      _statusMessage = 'Opening Team Sign-In...';
    });

    final signInFn =
        widget.onSignInWithGoogle ?? AuthService.instance.signInWithGoogle;
    final launched = await signInFn();

    if (!mounted) return;
    if (!launched) {
      final msg = AuthService.instance.authMessageNotifier.value;
      setState(() {
        _isBusy = false;
        _isError = true;
        _statusMessage = (msg != null && msg.isNotEmpty)
            ? msg
            : 'Could not open browser for Team Sign-In.';
      });
    } else {
      setState(() {
        _isBusy = AuthService.instance.isSyncingNotifier.value;
      });
    }
  }

  Future<void> _handleManualConnectAndSync() async {
    if (_isBusy || !_serverVerified) return;

    final tokenText = _tokenController.text.trim();
    setState(() {
      _isBusy = true;
      _isError = false;
      _statusMessage = 'Connecting and syncing facility catalog...';
    });

    await ApiService.setAuthToken(tokenText);

    final syncFn = widget.onSyncCatalog ?? ApiService.syncCatalog;
    final synced = await syncFn();

    if (synced) {
      AlertProfileService.instance.syncFromServer().catchError((_) => false);
      PushService.instance.registerCurrentToken().catchError((_) => false);
      if (mounted) {
        _completeOnboarding();
      }
      return;
    }

    if (mounted) {
      setState(() {
        _isBusy = false;
        _isError = true;
        _statusMessage =
            'Catalog sync failed. Verify your access token and retry.';
      });
    }
  }

  Future<void> _handleRetry() async {
    if (!_serverVerified) {
      await _handleVerifyServer();
    } else if (AuthService.instance.currentUser != null || _advancedExpanded) {
      await _handleManualConnectAndSync();
    } else {
      await _handleGoogleSignIn();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Center(
                    child: Image.asset(
                      'assets/images/logo_lockup_dark.png',
                      height: 140,
                      fit: BoxFit.contain,
                      semanticLabel: 'FarWarn Mission Control',
                    ),
                  ),
                  const SizedBox(height: 12),
                  const Text(
                    'Enter your FarWarn server address to get started, then sign in to sync your monitored facilities.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 14,
                      height: 1.45,
                      color: MissionControlTheme.textMuted,
                    ),
                  ),
                  const SizedBox(height: 24),

                  // STEP 1: Server Address & Verification
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              Container(
                                width: 24,
                                height: 24,
                                alignment: Alignment.center,
                                decoration: BoxDecoration(
                                  color: _serverVerified
                                      ? MissionControlTheme.safeGreen
                                      : MissionControlTheme.accentBlue,
                                  shape: BoxShape.circle,
                                ),
                                child: _serverVerified
                                    ? const Icon(Icons.check,
                                        size: 15,
                                        color: AppThemeTokens.textWhite)
                                    : const Text(
                                        '1',
                                        style: TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w700,
                                          color: AppThemeTokens.textWhite,
                                        ),
                                      ),
                              ),
                              const SizedBox(width: 10),
                              const Text(
                                'Server Address',
                                style: TextStyle(
                                    fontSize: 15, fontWeight: FontWeight.w600),
                              ),
                            ],
                          ),
                          const SizedBox(height: 14),
                          TextField(
                            controller: _urlController,
                            keyboardType: TextInputType.url,
                            textInputAction: TextInputAction.done,
                            onSubmitted: (_) => _handleVerifyServer(),
                            onChanged: (value) {
                              setState(() {
                                _urlError = null;
                                if (_serverVerified) {
                                  _serverVerified = false;
                                  _verifiedHost = null;
                                  _verifyMessage = null;
                                }
                              });
                            },
                            decoration: InputDecoration(
                              labelText: 'Server URL',
                              hintText: 'https://weather.yourdomain.com',
                              errorText: _urlError,
                              prefixIcon:
                                  const Icon(Icons.dns_outlined, size: 20),
                              filled: true,
                              fillColor: MissionControlTheme.surfaceDark,
                              border: const OutlineInputBorder(),
                            ),
                          ),
                          const SizedBox(height: 12),
                          ElevatedButton.icon(
                            icon: _isVerifying
                                ? const SizedBox(
                                    width: 16,
                                    height: 16,
                                    child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                        color: AppThemeTokens.textWhite),
                                  )
                                : Icon(_serverVerified
                                    ? Icons.verified_outlined
                                    : Icons.check_circle_outline),
                            label: Text(
                              _isVerifying
                                  ? 'VERIFYING...'
                                  : (_serverVerified
                                      ? 'SERVER VERIFIED'
                                      : 'VERIFY SERVER'),
                            ),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: _serverVerified
                                  ? MissionControlTheme.safeGreen
                                  : MissionControlTheme.accentBlue,
                              foregroundColor: AppThemeTokens.textWhite,
                              padding: const EdgeInsets.symmetric(vertical: 13),
                            ),
                            onPressed: _isVerifying || _isBusy
                                ? null
                                : _handleVerifyServer,
                          ),
                          if (_verifyMessage != null &&
                              _verifyMessage!.isNotEmpty) ...[
                            const SizedBox(height: 10),
                            Row(
                              children: [
                                Icon(
                                  _verifyIsError
                                      ? Icons.error_outline
                                      : (_serverVerified
                                          ? Icons.check_circle
                                          : Icons.info_outline),
                                  size: 16,
                                  color: _verifyIsError
                                      ? MissionControlTheme.alertRed
                                      : (_serverVerified
                                          ? MissionControlTheme.safeGreen
                                          : MissionControlTheme.accentBlue),
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    _verifyMessage!,
                                    style: TextStyle(
                                      fontSize: 12,
                                      color: _verifyIsError
                                          ? MissionControlTheme.alertRed
                                          : MissionControlTheme.textMuted,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),

                  // STEP 2: Sign In (unlocked only after server is verified)
                  Opacity(
                    opacity: _serverVerified ? 1.0 : 0.55,
                    child: ValueListenableBuilder<AuthUserProfile?>(
                      valueListenable: AuthService.instance.userNotifier,
                      builder: (context, currentUser, _) {
                        final bool isSignedInPendingSync = currentUser != null;
                        final String activeEmail = currentUser == null
                            ? ''
                            : (currentUser.email.isNotEmpty
                                ? currentUser.email
                                : (currentUser.name.isNotEmpty
                                    ? currentUser.name
                                    : 'Authorized Account'));

                        return Card(
                          child: Padding(
                            padding: const EdgeInsets.all(20),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Row(
                                  children: [
                                    Container(
                                      width: 24,
                                      height: 24,
                                      alignment: Alignment.center,
                                      decoration: BoxDecoration(
                                        color: _serverVerified
                                            ? MissionControlTheme.accentBlue
                                            : MissionControlTheme.borderDark,
                                        shape: BoxShape.circle,
                                      ),
                                      child: const Text(
                                        '2',
                                        style: TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w700,
                                          color: AppThemeTokens.textWhite,
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 10),
                                    Expanded(
                                      child: Text(
                                        _serverVerified && _verifiedHost != null
                                            ? 'Sign In to $_verifiedHost'
                                            : 'Sign In',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                            fontSize: 15,
                                            fontWeight: FontWeight.w600),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 14),
                                if (!_serverVerified) ...[
                                  const Text(
                                    'Verify your server address above to unlock sign-in.',
                                    style: TextStyle(
                                        fontSize: 13,
                                        color: MissionControlTheme.textDim),
                                  ),
                                ] else if (isSignedInPendingSync) ...[
                                  Container(
                                    padding: const EdgeInsets.only(bottom: 14),
                                    decoration: const BoxDecoration(
                                      border: Border(
                                        bottom: BorderSide(
                                            color:
                                                MissionControlTheme.borderDark),
                                      ),
                                    ),
                                    child: Row(
                                      children: [
                                        Container(
                                          width: 36,
                                          height: 36,
                                          decoration: BoxDecoration(
                                            color: MissionControlTheme
                                                .accentBlue
                                                .withValues(alpha: 0.16),
                                            shape: BoxShape.circle,
                                            border: Border.all(
                                              color: MissionControlTheme
                                                  .accentBlue
                                                  .withValues(alpha: 0.4),
                                            ),
                                          ),
                                          child: const Icon(
                                            Icons.person_outline,
                                            size: 20,
                                            color:
                                                MissionControlTheme.accentBlue,
                                          ),
                                        ),
                                        const SizedBox(width: 12),
                                        Expanded(
                                          child: Column(
                                            crossAxisAlignment:
                                                CrossAxisAlignment.start,
                                            children: [
                                              const Text(
                                                'Signed in as',
                                                style: TextStyle(
                                                  fontSize: 12,
                                                  color: MissionControlTheme
                                                      .textMuted,
                                                ),
                                              ),
                                              Text(
                                                activeEmail,
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                                style: const TextStyle(
                                                  fontSize: 15,
                                                  fontWeight: FontWeight.w600,
                                                  color: MissionControlTheme
                                                      .textMain,
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  const SizedBox(height: 12),
                                  const Text(
                                    'Zero facilities are currently synced. Retry catalog sync or continue to the workspace to add your first location.',
                                    style: TextStyle(
                                      fontSize: 12,
                                      color: MissionControlTheme.textMuted,
                                    ),
                                  ),
                                  const SizedBox(height: 14),
                                  ElevatedButton.icon(
                                    icon: const Icon(Icons.arrow_forward),
                                    label: const Text('CONTINUE TO WORKSPACE'),
                                    style: ElevatedButton.styleFrom(
                                      backgroundColor:
                                          MissionControlTheme.accentBlue,
                                      foregroundColor: AppThemeTokens.textWhite,
                                      padding: const EdgeInsets.symmetric(
                                          vertical: 14),
                                    ),
                                    onPressed:
                                        _isBusy ? null : _completeOnboarding,
                                  ),
                                  const SizedBox(height: 10),
                                  ElevatedButton.icon(
                                    icon: _isBusy
                                        ? const SizedBox(
                                            width: 18,
                                            height: 18,
                                            child: CircularProgressIndicator(
                                                strokeWidth: 2,
                                                color:
                                                    AppThemeTokens.textWhite),
                                          )
                                        : const Icon(Icons.sync),
                                    label: Text(_isBusy
                                        ? 'SYNCING FACILITY CATALOG...'
                                        : 'RETRY CATALOG SYNC'),
                                    style: ElevatedButton.styleFrom(
                                      backgroundColor:
                                          MissionControlTheme.safeGreen,
                                      foregroundColor: AppThemeTokens.textWhite,
                                      padding: const EdgeInsets.symmetric(
                                          vertical: 14),
                                    ),
                                    onPressed: _isBusy
                                        ? null
                                        : _handleManualConnectAndSync,
                                  ),
                                  const SizedBox(height: 10),
                                  OutlinedButton.icon(
                                    icon: const Icon(Icons.logout, size: 18),
                                    label:
                                        const Text('Sign Out / Switch Account'),
                                    style: OutlinedButton.styleFrom(
                                      foregroundColor:
                                          MissionControlTheme.textMain,
                                      side: const BorderSide(
                                          color:
                                              MissionControlTheme.borderDark),
                                      padding: const EdgeInsets.symmetric(
                                          vertical: 13),
                                      shape: RoundedRectangleBorder(
                                        borderRadius: BorderRadius.circular(
                                            AppThemeTokens.radiusMd),
                                      ),
                                    ),
                                    onPressed: _isBusy ? null : _handleSignOut,
                                  ),
                                ] else ...[
                                  ElevatedButton.icon(
                                    icon: _isBusy
                                        ? const SizedBox(
                                            width: 18,
                                            height: 18,
                                            child: CircularProgressIndicator(
                                                strokeWidth: 2,
                                                color: AppThemeTokens.bgDark),
                                          )
                                        : const Icon(Icons.login),
                                    label: Text(_isBusy
                                        ? 'CONNECTING...'
                                        : 'SIGN IN WITH TEAM ACCOUNT'),
                                    style: ElevatedButton.styleFrom(
                                      backgroundColor: AppThemeTokens.textWhite,
                                      foregroundColor: AppThemeTokens.bgDark,
                                      padding: const EdgeInsets.symmetric(
                                          vertical: 14),
                                    ),
                                    onPressed: (_isBusy || !_googleAuthEnabled)
                                        ? null
                                        : _handleGoogleSignIn,
                                  ),
                                  const SizedBox(height: 8),
                                  Text(
                                    _googleAuthEnabled
                                        ? 'Uses your authorized team account (Google, Microsoft, Apple, GitHub, or Facebook) and automatically syncs your facility catalog.'
                                        : 'Team Sign-In is not configured on this server. Use an administrator key or sign-in token below.',
                                    textAlign: TextAlign.center,
                                    style: const TextStyle(
                                        fontSize: 12,
                                        color: MissionControlTheme.textDim),
                                  ),
                                  const SizedBox(height: 12),
                                  Theme(
                                    data: Theme.of(context).copyWith(
                                        dividerColor: Colors.transparent),
                                    child: ExpansionTile(
                                      key: ValueKey(
                                          'token_login_tile_$_advancedExpanded'),
                                      tilePadding: EdgeInsets.zero,
                                      childrenPadding:
                                          const EdgeInsets.only(top: 8),
                                      initiallyExpanded: _advancedExpanded,
                                      onExpansionChanged: (expanded) {
                                        setState(
                                            () => _advancedExpanded = expanded);
                                      },
                                      leading: const Icon(
                                        Icons.key_outlined,
                                        color: MissionControlTheme.textMuted,
                                        size: 18,
                                      ),
                                      title: const Text(
                                        'Sign in with Admin Key or Token',
                                        style: TextStyle(
                                            fontSize: 13,
                                            fontWeight: FontWeight.w600),
                                      ),
                                      children: [
                                        TextField(
                                          controller: _tokenController,
                                          obscureText: _obscureToken,
                                          decoration: InputDecoration(
                                            labelText:
                                                'Administrator key or sign-in token',
                                            hintText:
                                                'Enter administrator key or sign-in token...',
                                            filled: true,
                                            fillColor:
                                                MissionControlTheme.surfaceDark,
                                            border: const OutlineInputBorder(),
                                            suffixIcon: IconButton(
                                              tooltip: _obscureToken
                                                  ? 'Show token'
                                                  : 'Hide token',
                                              icon: Icon(
                                                _obscureToken
                                                    ? Icons.visibility_outlined
                                                    : Icons
                                                        .visibility_off_outlined,
                                                size: 20,
                                              ),
                                              onPressed: () => setState(() =>
                                                  _obscureToken =
                                                      !_obscureToken),
                                            ),
                                          ),
                                        ),
                                        const SizedBox(height: 12),
                                        SizedBox(
                                          width: double.infinity,
                                          child: ElevatedButton.icon(
                                            style: ElevatedButton.styleFrom(
                                              backgroundColor:
                                                  MissionControlTheme.safeGreen,
                                              foregroundColor:
                                                  AppThemeTokens.textWhite,
                                              padding:
                                                  const EdgeInsets.symmetric(
                                                      vertical: 12),
                                            ),
                                            icon: _isBusy
                                                ? const SizedBox(
                                                    width: 16,
                                                    height: 16,
                                                    child:
                                                        CircularProgressIndicator(
                                                      strokeWidth: 2,
                                                      color: AppThemeTokens
                                                          .textWhite,
                                                    ),
                                                  )
                                                : const Icon(
                                                    Icons.cloud_sync_outlined,
                                                    size: 18),
                                            label: Text(_isBusy
                                                ? 'Connecting & Syncing...'
                                                : 'Connect & Sync'),
                                            onPressed: _isBusy
                                                ? null
                                                : _handleManualConnectAndSync,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                                if (_statusMessage != null &&
                                    _statusMessage!.isNotEmpty) ...[
                                  const SizedBox(height: 16),
                                  Container(
                                    padding: const EdgeInsets.all(12),
                                    decoration: BoxDecoration(
                                      color: _isError
                                          ? MissionControlTheme.alertRed
                                              .withValues(alpha: 0.12)
                                          : MissionControlTheme.accentBlue
                                              .withValues(alpha: 0.12),
                                      borderRadius: BorderRadius.circular(
                                          AppThemeTokens.radiusLg),
                                      border: Border.all(
                                        color: _isError
                                            ? MissionControlTheme.alertRed
                                            : MissionControlTheme.accentBlue
                                                .withValues(alpha: 0.5),
                                      ),
                                    ),
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.stretch,
                                      children: [
                                        Row(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            if (_isBusy && !_isError)
                                              const Padding(
                                                padding:
                                                    EdgeInsets.only(top: 2),
                                                child: SizedBox(
                                                  width: 16,
                                                  height: 16,
                                                  child:
                                                      CircularProgressIndicator(
                                                    strokeWidth: 2,
                                                    color: MissionControlTheme
                                                        .accentBlue,
                                                  ),
                                                ),
                                              )
                                            else
                                              Icon(
                                                _isError
                                                    ? Icons.error_outline
                                                    : Icons.info_outline,
                                                size: 18,
                                                color: _isError
                                                    ? MissionControlTheme
                                                        .alertRed
                                                    : MissionControlTheme
                                                        .accentBlue,
                                              ),
                                            const SizedBox(width: 10),
                                            Expanded(
                                              child: Text(
                                                _statusMessage!,
                                                style: TextStyle(
                                                  fontSize: 13,
                                                  color: _isError
                                                      ? MissionControlTheme
                                                          .textMain
                                                      : MissionControlTheme
                                                          .textMuted,
                                                ),
                                              ),
                                            ),
                                          ],
                                        ),
                                        if (_isError) ...[
                                          const SizedBox(height: 10),
                                          Row(
                                            mainAxisAlignment:
                                                MainAxisAlignment.end,
                                            children: [
                                              ElevatedButton.icon(
                                                style: ElevatedButton.styleFrom(
                                                  backgroundColor:
                                                      MissionControlTheme
                                                          .alertRed,
                                                  foregroundColor:
                                                      AppThemeTokens.textWhite,
                                                  padding: const EdgeInsets
                                                      .symmetric(
                                                      horizontal: 14,
                                                      vertical: 8),
                                                ),
                                                icon: const Icon(Icons.refresh,
                                                    size: 16),
                                                label: const Text('Retry'),
                                                onPressed: _isBusy
                                                    ? null
                                                    : _handleRetry,
                                              ),
                                            ],
                                          ),
                                        ],
                                      ],
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
