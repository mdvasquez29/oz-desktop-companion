# Source release review

The previous dependency set reported 26 advisories. Compatible updates removed the vulnerable Vite and lint/transitive paths. Electron required a supported-major update from 39 to 45.8.2; although declared as a dev dependency it is the desktop runtime, so its high-severity findings mattered. Renderer isolation lowers exposure but is not a substitute for runtime patches.

Remaining builder-only paths included tar archive traversal, minimatch/semver denial of service, and Windows process-spawning risks. They were not production React dependencies, but can matter during installation or packaging. This source release removes the optional electron-builder tool instead of overriding its incompatible transitive dependencies. No npm audit fix --force was used.

Final npm audit reports zero known vulnerabilities, including development packages. This is registry-based evidence, not a guarantee of absence. The final source is tested with Node 24; local model and Google requests require independent configuration and were not exercised against live services. Artwork provenance and limitations are separate in ASSETS.md.

The purple recall fix recognizes a limited set of common color preference statements. It does not infer that “like” necessarily means “favorite”. Memory retrieval remains heuristic and is not general semantic understanding. The regression closes SQLite connections and reopens the workspace before checking recall.
