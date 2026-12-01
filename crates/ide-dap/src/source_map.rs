//! Source paths for Go Remote sessions with a Windows client and a POSIX target.

use ide_core::{IdeError, IdeResult, ipc_path::to_ipc};
use serde::Deserialize;
use serde_json::Value;
use std::path::{Path, PathBuf};

#[derive(Deserialize)]
pub(crate) struct SourceMap {
    local: String,
    remote: String,
}

impl SourceMap {
    /// Consume OpenIDE's mapping before forwarding the attach request to Delve.
    pub(crate) fn take_from(arguments: &mut Value) -> IdeResult<Option<Self>> {
        let Some(value) = arguments.as_object_mut().and_then(|args| args.remove("__openideaSourceMap")) else {
            return Ok(None);
        };
        let mut map: Self = serde_json::from_value(value)
            .map_err(|e| IdeError::invalid(format!("invalid Go Remote source mapping: {e}")))?;
        map.local = windows_path(Path::new(&map.local));
        Ok(Some(map))
    }

    pub(crate) fn to_remote(&self, local: &Path) -> Option<PathBuf> {
        let local = windows_path(local);
        let relative = path_suffix(&local, &self.local, |part, prefix| {
            part == prefix || part.chars().flat_map(char::to_lowercase).eq(prefix.chars().flat_map(char::to_lowercase))
        })?;
        Some(append(&self.remote, relative))
    }

    pub(crate) fn to_local(&self, remote: &str) -> Option<PathBuf> {
        let relative = path_suffix(remote, &self.remote, |part, prefix| part == prefix)?;
        Some(append(&self.local, relative))
    }

    /// Delve also accepts file:line expressions as function breakpoints.
    pub(crate) fn to_remote_location(&self, location: &str) -> Option<String> {
        let (path, line) = location.rsplit_once(':')?;
        line.parse::<u32>().ok()?;
        let remote = self.to_remote(Path::new(path))?;
        Some(format!("{}:{line}", remote.display()))
    }
}

fn windows_path(path: &Path) -> String {
    to_ipc(path).replace('\\', "/")
}

/// Consume only complete prefix components and return the suffix verbatim.
fn path_suffix<'a>(mut path: &'a str, root: &str, matches: impl Fn(&str, &str) -> bool) -> Option<&'a str> {
    for prefix in root.trim_end_matches('/').split('/') {
        let (part, rest) = path.split_once('/').unwrap_or((path, ""));
        if !matches(part, prefix) {
            return None;
        }
        path = rest;
    }
    Some(path)
}

fn append(root: &str, relative: &str) -> PathBuf {
    if relative.is_empty() { root.into() } else { format!("{}/{relative}", root.trim_end_matches('/')).into() }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preserves_exact_file_mappings_and_remote_case() {
        let map = SourceMap { local: "//server/share/Foo.go".into(), remote: "/src/Foo.go".into() };
        assert_eq!(map.to_remote(Path::new(r"\\SERVER\share\Foo.go")), Some(PathBuf::from("/src/Foo.go")));
        assert_eq!(map.to_local("/src/Foo.go"), Some(PathBuf::from("//server/share/Foo.go")));
        assert_eq!(map.to_local("/src/foo.go"), None);
    }
}
